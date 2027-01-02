// Observe transport attempts below the retry layer, so each attempt carries its
// own reference through the server even when response headers never arrive.
(function installNetworkDiagnostics() {
  'use strict';
  if (window.BuiNetwork) return;
  const send = window.fetch.bind(window);
  const endpoint = '/api/diagnostics/network', prefix = 'buio:network:v1:';
  const known = new Set('math ai-chat arcade auth buzzer chinese class-games classroom classroom-audience english game games homework multiplication-checklist online-homework pet phonics pokemon-rpg quiz quiz-mode report room-type science-inquiry science-lab stats tower-defense whiteboard'.split(' '));
  const actions = new Map([
    ['/api/quiz/grade', 'quiz-grade'], ['/api/quiz/submit', 'quiz-submit'],
    ['/api/homework/records', 'homework-records'], ['/api/pet/access', 'pet-access'],
  ]);
  const moduleOf = path => {
    if (path === '/') return 'portal';
    const part = path.replace(/^\/(?:api\/)?/, '').split('/')[0];
    if (['login.html','quiz.html','dashboard.html','teacher-topics.html','tag-picker.html'].includes(part)) return 'math';
    if (part === 'report.html') return 'report';
    return known.has(part) ? part : 'other';
  };
  const page = moduleOf(location.pathname);
  const pagePart = location.pathname.split('/').filter(Boolean).pop() || '';
  const screens = ['teacher','student','class-teacher','class-student','practice','host','preview','material-changes'];
  const mathScreens = { 'dashboard.html': 'dashboard', 'login.html': 'login', 'quiz.html': 'quiz', 'teacher-topics.html': 'topics', 'tag-picker.html': 'tags' };
  const screen = screens.includes(pagePart) ? pagePart : mathScreens[pagePart] || 'entry';
  const browser = /Safari\//.test(navigator.userAgent) && !/(?:Chrom(?:e|ium)|Edg|CriOS|FxiOS|OPR)\//.test(navigator.userAgent) ? 'safari' : 'other';
  function makeId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }
  const pending = new Map();
  let timer, sending = false, delay = 1000;
  // app.<domain> and app2.<domain> reach the same server over separate network
  // paths and share one login. When every request to this hostname is stuck,
  // the other one opens a connection of its own. Other hostnames have no pair.
  const pair = /^app(2?)\.(.+)$/.exec(location.hostname);
  const backupOrigin = pair ? location.protocol + '//app' + (pair[1] ? '' : '2') + '.' + pair[2] + (location.port ? ':' + location.port : '') : null;
  // Only assets from BuiO itself (never proxy-injected analytics, /cdn-cgi/ or third-party scripts) belong to our health checks and recovery UI.
  const ownAsset = value => {
    try {
      const url = new URL(value, location.href);
      return (url.origin === location.origin || url.origin === backupOrigin) && !url.pathname.startsWith('/cdn-cgi/');
    } catch { return false; }
  };
  let backupActive = false;
  // With a second path to fall back on, decide sooner: the sign-in check on the
  // portal gives up after five seconds.
  const probeLimit = backupOrigin ? 2500 : 4000, patience = 2000;
  function remove(key) {
    pending.delete(key);
    try { localStorage.removeItem(prefix + key); } catch {}
  }
  function trim() {
    while (pending.size > 32) remove(pending.keys().next().value);
  }
  try {
    for (const key of Object.keys(localStorage).filter(key => key.startsWith(prefix))) {
      try {
        const event = JSON.parse(localStorage.getItem(key));
        if (event?.at > Date.now() - 86400000) pending.set(key.slice(prefix.length), event);
        else localStorage.removeItem(key);
      } catch { localStorage.removeItem(key); }
    }
    trim();
  } catch { /* Private or restricted storage can still report from memory. */ }
  function schedule() {
    if (!timer && !sending && pending.size && navigator.onLine !== false) timer = setTimeout(flush, delay);
  }
  async function flush() {
    timer = null;
    for (const [key, event] of pending) if (event.at < Date.now() - 86400000) remove(key);
    if (!pending.size || sending || !navigator.onLine) return;
    sending = true;
    const batch = [...pending.entries()].filter(([, event]) => event.probe !== 'pending' || event.at < Date.now() - 10000).slice(0, 12);
    if (!batch.length) { sending = false; timer = setTimeout(flush, 1000); return; }
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await send((backupActive ? backupOrigin : '') + endpoint, { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        cache: 'no-store', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ events: batch.map(([, event]) => event) }) });
      if (!res.ok && res.status !== 400) throw Error();
      batch.forEach(([key]) => remove(key)); delay = 1000;
    } catch { delay = Math.min(60000, 2 * delay); }
    finally { clearTimeout(deadline); sending = false; schedule(); }
  }
  // When something stalls, ask whether this tab can reach BuiO at all. A failed
  // probe while the device is online means every request to the site is stuck
  // (for example a dead connection the browser keeps reusing), not one endpoint;
  // a passing probe points at that request, the page code or the server route.
  let probing = null, lastProbe = null, recheck, rechecks = 0;
  async function probeAt(origin, limit = probeLimit) {
    const start = performance.now(), controller = new AbortController();
    let deadline, probe;
    // Safari can acknowledge an abort late; the timer alone decides the outcome.
    const expired = new Promise(resolve => { deadline = setTimeout(() => { controller.abort(); resolve('timeout'); }, limit); });
    const attempt = send(origin + '/health/live?probe=' + Date.now(), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
      .then(async res => { await res.arrayBuffer(); return res.ok ? 'ok' : 'error'; })
      .catch(() => controller.signal.aborted ? 'timeout' : 'error');
    try { probe = await Promise.race([attempt, expired]); } finally { clearTimeout(deadline); }
    return { probe, probeMs: Math.round(performance.now() - start) };
  }
  function probeOrigin() {
    if (lastProbe && performance.now() - lastProbe.checkedAt < (lastProbe.probe !== 'ok' && backupOrigin && !backupActive ? 1000 : 5000)) return Promise.resolve(lastProbe);
    return probing ||= (async () => {
      const primary = probeAt('');
      // A healthy host answers well within this head start, so the backup is
      // contacted only when something is already wrong.
      const early = backupOrigin && await Promise.race([primary, new Promise(resolve => setTimeout(resolve, lastProbe && lastProbe.probe !== 'ok' ? 0 : 800))]);
      const second = backupOrigin && early?.probe !== 'ok' ? probeAt(backupOrigin, 3000) : null;
      const result = await primary;
      const backup = result.probe !== 'ok' && second ? (await second).probe : undefined;
      lastProbe = { ...result, ...(backup && { backup }), checkedAt: performance.now() };
      probing = null;
      const switched = result.probe !== 'ok' && backup === 'ok' && navigator.onLine;
      if (switched !== backupActive) {
        backupActive = switched;
        // Record the rescue itself: the requests it saves never report a failure.
        if (switched) report('connect', 'connection', 'timeout', result.probeMs);
        window.dispatchEvent(new CustomEvent('buio:route', { detail: { backup: switched } }));
        if (switched) void leaveStuckPage();
      }
      // The first connection to the backup is new and can itself be lost. Ask
      // again soon rather than leave everything waiting on the stuck one.
      clearTimeout(recheck);
      if (result.probe === 'ok' || switched) rechecks = 0;
      else if (backupOrigin && rechecks++ < 5) recheck = setTimeout(checkRoute, 1000);
      window.dispatchEvent(new CustomEvent(result.probe === 'ok' || switched ? 'buio:reachable' : 'buio:unreachable', { detail: { online: navigator.onLine } }));
      return lastProbe;
    })();
  }
  // Called early for a request that has not answered yet. Without a paired host
  // there is nothing to switch to, so the ordinary deadlines apply unchanged.
  function checkRoute() {
    if (backupOrigin && !backupActive && navigator.onLine) void probeOrigin();
  }
  // Same-site address of a request while the backup is in use. Assets are only
  // taken from app2: the CDN copies on app. carry no cross-origin permission.
  function backupUrl(url, asset = false) {
    if (!backupActive || (asset && pair[1])) return null;
    // Return to the normal path once it answers again.
    if (performance.now() - lastProbe.checkedAt > 60000) void probeOrigin();
    return backupOrigin + url.pathname + url.search;
  }
  // What exists only on this device, as plain data, so it can follow a person to
  // another address of the site. Recordings are not plain data and stay behind.
  const device = (() => {
    const stores = [['buio-pending-writes', 'writes', 'id'], ['buio-pet-brawl', 'sessions', 'studentId'], ['buio-pet-coin-pusher', 'studentSessions', 'studentId']];
    const within = (ms, work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(Error('Timed out')), ms))]);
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
    const age = value => { try { const at = (typeof value === 'string' ? JSON.parse(value) : value)?.updatedAt; return Number.isFinite(at) ? at : null; } catch { return null; } };
    const owner = (row, definition) => definition[1] === 'writes' ? row.accountId : row.studentId;
    async function collect(studentId) { return owned(await read(), studentId); }
    function owned({ rows, ...data }, studentId) {
      for (const definition of stores) {
        const mine = (rows[definition[0]] || []).filter(row => owner(row, definition) === studentId);
        const transferable = mine.filter(row => plain(row));
        if (transferable.length < mine.length) data.incomplete = true;
        if (transferable.length) data.stores[definition[0]] = transferable;
      }
      return data;
    }
    async function read() {
      const data = { stores: {}, session: {}, local: {}, rows: {} };
      // Never silently truncate a queue. A blocked store must not stop login.
      await Promise.all(stores.map(async definition => {
        try {
          data.rows[definition[0]] = await within(1800, withStore(definition, 'readonly', store => store.getAll()));
        } catch { data.incomplete = true; }
      }));
      try {
        for (const [area, into] of [[sessionStorage, data.session], [localStorage, data.local]]) for (const key of Object.keys(area)) {
          if (key.startsWith('buio:moved') || key === 'buio:partial' || key === 'assessmentData' || key.startsWith('buio:network:')) continue;
          const value = area.getItem(key);
          if (value !== null) into[key] = value;
        }
      } catch { data.incomplete = true; }
      return data;
    }

    // Each part is a separate one-use ticket. The fragment carries opaque keys,
    // never student data. A partial set cannot be mistaken for a complete move.
    async function transfer(origin, data, studentId) {
      try { return await sendParts(origin, data, studentId); }
      catch (error) {
        // Prefer unsent work if a large game save or a busy server prevents
        // transferring everything. Never write a completion receipt for this.
        if (!studentId || !data) throw error;
        const writes = data.stores?.['buio-pending-writes'];
        return sendParts(origin, { incomplete: true, stores: { 'buio-pending-writes': writes } }, studentId);
      }
    }
    async function sendParts(origin, data, studentId) {
      const started = performance.now();
      const post = async part => {
        const response = await within(8000, send(origin + '/api/auth/handoff', {
          method: 'POST', credentials: 'include', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', ...(studentId ? { 'X-BuiO-Account': studentId } : {}) },
          body: JSON.stringify({ data: part }),
        }));
        if (!response.ok) throw Error('Handoff failed');
        const result = await within(4000, response.json());
        if (!result.ticket) throw Error('Missing ticket');
        studentId = result.studentId;
        return result.ticket;
      };
      const fields = new URLSearchParams();
      const raw = JSON.stringify(data);
      if (raw.length < 240000) {
        fields.set('ticket', await post(data));
        return fields;
      }
      const batch = makeId(), count = Math.ceil(raw.length / 240000);
      if (count > 200) throw Error('Transfer exceeds capacity');
      for (let index = 0; index < count; index++) {
        if (performance.now() - started > 40000) throw Error('Transfer took too long');
        const chunk = raw.slice(index * 240000, (index + 1) * 240000);
        fields.append(index ? 'part' : 'ticket', await post({ batch, index, count, chunk }));
        if (!studentId) break;
      }
      return fields;
    }
    // From a retired address, whatever is already here is newer and stays. From
    // the paired address the arriving copy is the one just in use, unless both
    // are dated and this one is later.
    async function restore(data, studentId) {
      if (!data || !studentId) return true;
      let complete = !data.incomplete;
      const replace = (found, next) => data.current && !(age(found) !== null && age(next) !== null && age(found) > age(next));
      // Commit pending saves before copying game progress and preferences.
      for (const definition of stores) {
        const rows = data.stores?.[definition[0]];
        if (!Array.isArray(rows)) continue;
        try {
          await within(4000, withStore(definition, 'readwrite', store => {
            for (const row of rows) {
              if (owner(row, definition) !== studentId) continue;
              const found = store.get(row[definition[2]]);
              found.onsuccess = () => {
                if (!found.result || (definition[1] !== 'writes' && replace(found.result, row))) store.put(row);
              };
            }
          }));
        } catch { complete = false; }
      }
      try {
        for (const [area, values] of [[sessionStorage, data.session], [localStorage, data.local]]) {
          for (const [key, value] of Object.entries(values || {})) {
            if (key.startsWith('buio:moved') || typeof value !== 'string') continue;
            // One value that no longer fits must not cost the ones after it.
            try {
              const found = area.getItem(key);
              if (found === null || replace(found, value)) area.setItem(key, value);
            } catch { complete = false; }
          }
        }
      } catch { complete = false; }
      return complete;
    }
    // For the paired address: parts that each stand alone, so whatever arrives in
    // time is of use. Unsent work goes first, then the smallest items.
    function pack(data) {
      const items = [];
      const add = (area, key, value, rank) => items.push({ area, key, value, rank, size: JSON.stringify(value).length + key.length + 8 });
      for (const [name, rows] of Object.entries(data.stores)) for (const row of rows) add('stores', name, row, name === 'buio-pending-writes' ? 0 : 1);
      for (const area of ['session', 'local']) for (const [key, value] of Object.entries(data[area])) add(area, key, value, 1);
      items.sort((a, b) => a.rank - b.rank || a.size - b.size);
      const parts = [];
      let part, size = 0, skipped = false;
      for (const { area, key, value, size: length } of items) {
        // The server takes one MiB of UTF-8 per ticket.
        if (length > 240000 && new TextEncoder().encode(JSON.stringify(value)).length > 1000000) { skipped = true; continue; }
        // A small first part gets unsent work across even a very slow connection.
        if (!part || size + length > (parts.length === 1 ? 60000 : 240000)) { parts.push(part = { stores: {}, session: {}, local: {}, current: true }); size = 0; }
        size += length;
        if (area === 'stores') (part.stores[key] ||= []).push(value); else part[area][key] = value;
      }
      return { parts, skipped };
    }
    // Run over every item, a few at a time, until the time is up. True if all succeeded.
    async function each(items, left, run) {
      const queue = [...items]; let complete = true;
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (queue.length) {
          if (left() <= 0) { complete = false; return; }
          try { if (await within(left(), run(queue.shift())) === false) complete = false; } catch { complete = false; }
        }
      }));
      return complete;
    }
    // Someone is in the middle of a lesson on a stuck connection, so this takes
    // at most five seconds and never asks anything of them.
    async function toBackup(origin) {
      const end = performance.now() + 5000, left = () => end - performance.now();
      const post = (path, body, studentId) => within(left(), send(origin + '/api/auth/handoff' + path, {
        method: 'POST', credentials: 'include', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(studentId ? { 'X-BuiO-Account': studentId } : {}) },
        body: JSON.stringify(body),
      }).then(response => { if (!response.ok) throw Error('Handoff unavailable'); return response.json(); }));
      const [{ studentId }, all] = await Promise.all([post('/target', {}), read()]);
      const fields = new URLSearchParams();
      if (!studentId) return fields;
      const data = owned(all, studentId), { parts, skipped } = pack(data);
      let complete = !data.incomplete && !skipped;
      const give = async (name, part) => {
        const { ticket } = await post('', { data: part }, studentId);
        if (!ticket) throw Error('Missing ticket');
        fields.append(name, ticket);
      };
      if (parts.length) {
        await give('ticket', parts[0]);
        if (!await each(parts.slice(1), left, part => give('part', part))) complete = false;
      }
      if (!complete) fields.set('partial', '1');
      return fields;
    }
    return { collect, restore, transfer, toBackup, each, within };
  })();
  // The stamp stops a page from bouncing between hosts when both are poor.
  const arrivedAt = Number(new URLSearchParams(location.search).get('_route')) || 0;
  let opening = false;
  async function openBackup(target = location) {
    if (opening) return;
    opening = true;
    const url = new URL(backupOrigin + target.pathname + target.search + target.hash);
    url.searchParams.set('_route', Date.now());
    let next = url.href;
    try {
      // Pages with unsaved state write it now, then everything goes along: a
      // game in progress, a teacher's hold on a room, progress kept on the device.
      window.dispatchEvent(new CustomEvent('buio:leaving'));
      const fields = await device.toBackup(backupOrigin);
      if ([...fields].length) {
        fields.set('to', url.pathname + url.search + url.hash);
        next = backupOrigin + '/arrive#' + fields;
      }
    } catch {
      next = backupOrigin + '/arrive#' + new URLSearchParams({ partial: '1', to: url.pathname + url.search + url.hash });
    }
    window.stop();
    location.replace(next);
    setTimeout(() => { opening = false; }, 8000);
  }
  // Opening another page is a request too, and once it has begun Safari runs
  // nothing more here. So ask first: a healthy site answers in one round trip,
  // and a stuck one sends the visit through the backup instead.
  let visit = 0;
  async function goTo(target) {
    const url = new URL(target, location.href), turn = ++visit;
    if (backupOrigin && url.origin === location.origin && navigator.onLine) {
      if (!backupActive) await probeOrigin();
      if (turn !== visit) return; // a later choice replaced this one
      if (backupActive) {
        // Stored reports belong to this hostname, so hand them over before leaving.
        await Promise.race([flush(), new Promise(resolve => setTimeout(resolve, 1500))]);
        openBackup(url);
        return;
      }
    }
    location.href = url.href;
  }
  document.addEventListener('click', event => {
    const link = event.target?.closest?.('a[href]');
    if (!backupOrigin || !link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
      || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
    event.preventDefault();
    void goTo(url);
  });
  let touched = false;
  addEventListener('input', () => { touched = true; }, true);
  // Only a page that never became usable moves by itself. Anything already on
  // screen, or typed, stays until the person chooses to leave it.
  function stillStarting() {
    if (/^\/(?:move|arrive)\/?$/.test(location.pathname)) return false;
    const boot = document.getElementById('buio-boot');
    if (boot) return !boot.hidden;
    return document.readyState !== 'complete' || Boolean(document.querySelector('.boot-screen'));
  }
  async function leaveStuckPage() {
    if (touched || Date.now() - arrivedAt < 60000 || !stillStarting()) return;
    await Promise.race([flush(), new Promise(resolve => setTimeout(resolve, 1500))]);
    if (backupActive && !touched && stillStarting()) openBackup();
  }
  if (backupOrigin) {
    setTimeout(() => { if (stillStarting()) checkRoute(); }, Math.max(0, 3000 - performance.now()));
    if (arrivedAt) addEventListener('load', () => {
      const url = new URL(location.href);
      url.searchParams.delete('_route');
      history.replaceState(history.state, '', url);
    }, { once: true });
  }
  function store(key, event) {
    pending.set(key, event);
    try { localStorage.setItem(prefix + key, JSON.stringify(event)); } catch {}
  }
  function report(operation, phase, outcome, elapsedMs, fields = {}) {
    const id = fields.id || makeId();
    const key = [id, phase, outcome].join('.');
    const probe = ['slow', 'timeout', 'network'].includes(outcome) && navigator.onLine;
    const event = { id, at: Date.now(), online: navigator.onLine, browser, visibility: document.visibilityState, page, screen, module: page, operation,
      phase, outcome, elapsedMs: Math.min(86400000, Math.max(0, Math.round(elapsedMs))), ...fields, ...(probe ? { probe: 'pending' } : {}) };
    store(key, event);
    trim(); schedule();
    if (probe) probeOrigin().then(({ probe, probeMs, backup }) => {
      if (pending.get(key) === event) store(key, { ...event, probe, probeMs, ...(backup && { backup }) });
    });
    return id;
  }
  function wake() { clearTimeout(timer); timer = null; delay = 250; schedule(); }
  addEventListener('online', wake);
  addEventListener('pageshow', wake);
  schedule();
  // The CDN in front of app. refuses bodies over 100 MB; app2. has no such limit.
  const uploadOrigin = () => pair && !pair[1] ? backupOrigin : '';
  window.BuiNetwork = { device, uploadOrigin, report, makeId, pageReady, probeOrigin, checkRoute, patience, goTo, backupUrl, openBackup, ownAsset, usingBackup: () => backupActive };

  // Use only coarse, known operation names. Never send URLs, query strings,
  // payloads, error messages, student identifiers, credentials or answers.
  window.fetch = async function tracedFetch(input, options = {}) {
    const path = new URL(input?.url || input, location.href);
    // Pages that load only this layer have nothing above it to re-address them.
    const rerouted = path.origin === location.origin && path.pathname.startsWith('/api/') && path.pathname !== endpoint
      && !(input instanceof Request) && !options.keepalive && backupUrl(path);
    if (rerouted) {
      input = rerouted; path.host = new URL(rerouted).host;
      options = { ...options, credentials: 'include', mode: 'cors' };
    }
    const viaBackup = path.origin === backupOrigin;
    if ((path.origin !== location.origin && !viaBackup) || !path.pathname.startsWith('/api/') || path.pathname === endpoint) return send(input, options);
    const headers = new Headers(options.headers ?? input?.headers);
    const supplied = headers.get('X-BuiO-Request-ID');
    const id = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(supplied) ? supplied : makeId();
    headers.set('X-BuiO-Request-ID', id);
    const signal = options.signal ?? input?.signal;
    const operation = path.pathname === '/api/auth/login' ? 'login' : path.pathname === '/api/auth/me' ? 'identity' : 'api';
    const fields = { id, module: moduleOf(path.pathname), action: actions.get(path.pathname),
      method: String(options.method || input?.method || 'GET').toUpperCase(), ...(viaBackup && { route: 'backup' }) };
    const start = performance.now();
    let phase = 'headers', alarm, reported = false;
    const mark = outcome => report(operation, phase, outcome, performance.now() - start, fields);
    const slow = () => { alarm = setTimeout(() => mark('slow'), 12000); };
    const failed = error => {
      const reason = signal?.reason || error;
      if (reported || (signal?.aborted && reason?.name !== 'TimeoutError')) return;
      reported = true;
      mark(reason?.name === 'TimeoutError' ? 'timeout' : navigator.onLine ? 'network' : 'offline');
    };
    const aborted = () => { clearTimeout(alarm); failed(signal.reason); };
    function watch() { slow(); signal?.addEventListener('abort', aborted, { once: true }); }
    function stop() { clearTimeout(alarm); signal?.removeEventListener('abort', aborted); }
    watch();
    let response;
    try { response = await send(input, { ...options, headers }); }
    catch (error) { failed(error); throw error; }
    finally { stop(); }
    fields.headersMs = Math.round(performance.now() - start);
    fields.status = response.status;
    if ([408,504].includes(response.status)) mark('http-timeout');
    else if (response.status >= 500) mark('http-error');
    // Preserve the original Response, streaming, and the caller's cancellation.
    // The shared JSON loader consumes arrayBuffer; independent modules often use json directly.
    for (const method of ['arrayBuffer', 'json', 'text', 'blob', 'formData']) {
      const read = response[method].bind(response);
      Object.defineProperty(response, method, { configurable: true, value: async (...args) => {
        phase = 'body'; watch();
        try {
          const value = await read(...args);
          if (operation === 'login') mark('completed');
          return value;
        } catch (error) { failed(error); throw error; }
        finally { stop(); }
      } });
    }
    return response;
  };
  const navigation = performance.getEntriesByType('navigation')[0];
  const documentId = navigation?.serverTiming?.find(metric => metric.name === 'requestid')?.description;
  const pageFields = documentId ? { id: documentId } : {};
  if (navigation?.responseStart > 0) {
    pageFields.dnsMs = Math.round(navigation.domainLookupEnd - navigation.domainLookupStart);
    pageFields.connectMs = Math.round(navigation.connectEnd - navigation.connectStart);
    pageFields.firstByteMs = Math.round(navigation.responseStart - navigation.requestStart);
  }
  let usable = false;
  function navigationFields() {
    return { ...pageFields, responseEndMs: navigation?.responseEnd || undefined,
      interactiveMs: navigation?.domInteractive || undefined, loadEndMs: navigation?.loadEventEnd || undefined };
  }
  function pageReady() {
    if (usable) return;
    usable = true;
    const now = performance.now();
    if (now >= 4000) report('document', 'page', 'completed', now, navigationFields());
  }
  const reportPage = () => report('document', 'page', 'slow', performance.now(), navigationFields());
  if (page === 'portal' && document.getElementById('buio-boot')) {
    setTimeout(() => { if (!usable) reportPage(); }, Math.max(0, 12000 - performance.now()));
  } else if (document.readyState !== 'complete') {
    const deadline = setTimeout(() => { if (!usable && document.readyState !== 'complete') reportPage(); }, Math.max(0, 12000 - performance.now()));
    addEventListener('load', () => clearTimeout(deadline), { once: true });
  } else if (navigation?.loadEventEnd >= 12000) reportPage();
  addEventListener('error', event => {
    const tag = event.target;
    if (!tag?.matches?.('script[src],link[rel="stylesheet"],link[rel="modulepreload"]')) return;
    const address = tag.src || tag.href;
    if (!ownAsset(address)) return;
    const path = new URL(address, location.href).pathname;
    const asset = path.includes('/portal-assets/') ? 'portal'
      : path.startsWith('/shared/') ? 'shared'
      : path.startsWith('/socket.io/') ? 'socket-sdk'
      : path.startsWith('/pet/assets/') ? 'pet'
      : path.includes('/GameAudio.js') ? 'game-audio' : 'other';
    report(tag.tagName === 'SCRIPT' || tag.rel === 'modulepreload' ? 'script' : 'style', 'asset', 'resource-error', performance.now(), { asset });
  }, true);
})();

// Small, local loading UI for every BuiO entry point. Only safe reads retry;
// writes continue to use their existing transactions/idempotency/outbox rules.
(function () {
  'use strict';
  if (window.BuiLoading || document.currentScript?.hasAttribute('data-network-only')) return;
  const nativeFetch = window.fetch.bind(window);
  const jobs = new Map(), recoveries = new WeakMap(), panels = new Map();
  const reads = new Map();
  let sequence = 0, status, showTimer, hideTimer, slowTimer, offlineDone;
  const english = () => (window.BuiI18n?.lang || document.documentElement.lang || '').startsWith('en');
  const say = (zh, en) => english() ? en : zh;
  const transientStatuses = new Set([408, 425, 429, 500, 502, 503, 504]);
  const technical = /load.?fail|failed to (?:load|fetch)|could not (?:load|fetch)|unable to load|fetch failed|network.?error|network request|load failed|loading chunk|dynamically imported module|importing a module|connection (?:failed|error)|HTTP\s*5\d\d|載入失敗|讀取失敗|未能(?:載入|讀取|連線)|連線(?:失敗|錯誤)|網絡(?:錯誤|中斷)|網路(?:錯誤|中斷)|連接(?:失敗|錯誤)|server error|internal server|服務.*(?:逾時|連線)|timeout|timed out|ETIMEDOUT|ECONNRESET|ECONNREFUSED|PERMISSION_DENIED|Unexpected token|Unexpected end of|invalid JSON|伺服器回應/i;
  // Set when a diagnostic probe could not reach BuiO while the device was online.
  let unreachable = false;
  const isSafari = /Safari\//.test(navigator.userAgent) && !/(?:Chrom(?:e|ium)|Edg|CriOS|FxiOS|OPR)\//.test(navigator.userAgent);
  const unreachableAdvice = () => isSafari
    ? say('暫時未能連接 BuiO。如其他網站正常，請完全關閉 Safari 後再開啟。', 'BuiO cannot be reached right now. If other websites work, fully close Safari and open it again.')
    : say('暫時未能連接 BuiO。如其他網站正常，請關閉瀏覽器後再開啟。', 'BuiO cannot be reached right now. If other websites work, close the browser and open it again.');
  window.addEventListener('buio:unreachable', event => { if (event.detail?.online) { unreachable = true; renderStatus(); refreshPanels(); } });
  window.addEventListener('buio:reachable', () => { if (unreachable) { unreachable = false; renderStatus(); refreshPanels(); } });
  const loadingText = /^(?:載入中|讀取中|正在(?:載入|讀取|準備|連接|重新連線|同步|儲存|等候)|Loading(?:\b|…)|Waiting\b|Preparing\b|Connecting\b|Reconnecting\b|Saving\b)/i;

  // Reloading through a stuck connection would only wait on it again.
  const reload = () => window.BuiNetwork.usingBackup() ? window.BuiNetwork.openBackup() : location.reload();
  // Requests already use the backup. Live rooms and unfinished downloads on this
  // page still hold the old connection, so offer to reopen it there.
  let routeNotice;
  window.addEventListener('buio:route', event => {
    routeNotice?.remove(); routeNotice = null;
    if (!event.detail.backup || !document.body) return;
    const panel = document.createElement('div'); panel.className = 'buio-loading-panel buio-loading-floating';
    panel.setAttribute('role', 'status'); panel.dataset.buioRoute = '';
    const copy = document.createElement('span'); copy.className = 'buio-loading-copy';
    const title = document.createElement('strong'), detail = document.createElement('small'); copy.append(title, detail);
    title.textContent = say('已改用後備線路', 'Using the backup connection');
    detail.textContent = say('如畫面仍然停住，請重新開啟此頁。未儲存的文字可能不會保留。', 'If this page is still stuck, reopen it. Unsaved text may not be kept.');
    const open = document.createElement('button'); open.type = 'button'; open.textContent = say('重新開啟', 'Reopen'); open.onclick = () => window.BuiNetwork.openBackup();
    const close = document.createElement('button'); close.type = 'button'; close.textContent = say('繼續使用', 'Keep going'); close.onclick = () => { panel.remove(); routeNotice = null; };
    panel.append(copy, open, close); document.body.append(panel); routeNotice = panel;
  });
  // Left by /arrive when not everything on the device could come along in time.
  function showPartial() {
    try { if (!sessionStorage.getItem('buio:partial')) return; } catch { return; }
    const panel = document.createElement('div'); panel.className = 'buio-loading-panel buio-loading-floating';
    panel.setAttribute('role', 'status'); panel.dataset.buioPartial = '';
    const copy = document.createElement('span'); copy.className = 'buio-loading-copy';
    const title = document.createElement('strong'), detail = document.createElement('small'); copy.append(title, detail);
    title.textContent = say('已轉用後備線路，可以繼續使用', 'You can carry on using the backup connection');
    detail.textContent = say('部分進度或錄音未能帶過來，仍保留在這部裝置的原線路。請勿清除瀏覽器資料。', 'Some progress or recordings stayed with the original connection on this device. Please do not clear browser data.');
    const close = document.createElement('button'); close.type = 'button'; close.textContent = say('知道了', 'OK'); close.onclick = () => { panel.remove(); try { sessionStorage.removeItem('buio:partial'); } catch {} };
    panel.append(copy, close); document.body.append(panel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', showPartial, { once: true }); else showPartial();
  function mountStatus() {
    if (status || !document.body) return;
    status = document.createElement('div');
    status.id = 'buio-loading-status'; status.className = 'buio-loading-status'; status.hidden = true;
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const spinner = document.createElement('span'); spinner.className = 'buio-spinner'; spinner.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span'); copy.className = 'buio-loading-copy';
    const title = document.createElement('strong'), detail = document.createElement('small'); copy.append(title, detail);
    const retry = document.createElement('button'); retry.type = 'button'; retry.hidden = true;
    retry.onclick = reload;
    status.append(spinner, copy, retry); document.body.append(status);
  }
  function renderStatus() {
    mountStatus(); if (!status) return;
    if (!jobs.size) {
      clearTimeout(showTimer); showTimer = null; clearTimeout(slowTimer);
      hideTimer = setTimeout(() => { if (!jobs.size) status.hidden = true; }, 160);
      return;
    }
    clearTimeout(hideTimer);
    const active = [...jobs.values()];
    const age = Date.now() - Math.min(...active.map(job => job.at));
    const writable = active.some(job => job.write);
    status.querySelector('strong').textContent = !navigator.onLine
      ? say('正在等候網絡連線…', 'Waiting for a connection…')
      : active.find(job => job.label)?.label || (writable ? say('正在處理…', 'Working…') : say('正在載入…', 'Loading…'));
    status.querySelector('small').textContent = unreachable && navigator.onLine ? unreachableAdvice()
      : age >= 10000 ? say('準備需時較長，請稍候。', 'This is taking a little longer. Please wait.') : '';
    const retry = status.querySelector('button'); retry.hidden = writable || age < 30000;
    retry.textContent = say('重新載入', 'Reload');
    if (status.hidden && !showTimer) showTimer = setTimeout(() => { showTimer = null; if (jobs.size) { status.hidden = false; renderStatus(); } }, 450);
    clearTimeout(slowTimer); slowTimer = setTimeout(renderStatus, 2000);
  }
  function begin(label, { write = false } = {}) {
    const id = ++sequence; jobs.set(id, { label, write, at: Date.now() }); renderStatus();
    let finished = false;
    const done = () => { if (finished) return; finished = true; jobs.delete(id); renderStatus(); };
    done.update = next => { const job = jobs.get(id); if (job) { job.label = next; renderStatus(); } };
    return done;
  }
  async function run(task, label, options) {
    const done = begin(label, options);
    try { return await (typeof task === 'function' ? task() : task); } finally { done(); }
  }
  function watchScene(scene, { recoverOnError = true } = {}) {
    const label = say('正在載入遊戲素材…', 'Loading game assets…');
    const done = begin(label);
    const progress = value => done.update(`${label} ${Math.round(value * 100)}%`);
    const failed = () => { if (recoverOnError) recover(new Error('Game asset loading')); };
    const finish = () => { done(); scene.load.off('progress', progress); scene.load.off('loaderror', failed); scene.load.off('complete', finish); scene.events.off('create', finish); scene.events.off('shutdown', finish); scene.events.off('destroy', finish); };
    scene.load.on('progress', progress); scene.load.on('loaderror', failed); scene.load.once('complete', finish);
    scene.events.once('create', finish); scene.events.once('shutdown', finish); scene.events.once('destroy', finish);
    return finish;
  }
  function wait(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) { reject(signal.reason || new DOMException('Aborted', 'AbortError')); return; }
      const abort = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); reject(signal.reason || new DOMException('Aborted', 'AbortError')); };
      const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
      signal?.addEventListener('abort', abort, { once: true });
    });
  }
  function waitForConnection(signal) {
    if (navigator.onLine) return Promise.resolve();
    window.BuiNetwork.report('api', 'connection', 'offline', 0);
    return new Promise((resolve, reject) => {
      const clean = () => { clearTimeout(timer); window.removeEventListener('online', online); signal?.removeEventListener('abort', abort); };
      const online = () => { clean(); resolve(); };
      const abort = () => { clean(); reject(signal?.reason || new DOMException('Aborted', 'AbortError')); };
      const timer = setTimeout(() => { clean(); reject(new DOMException('Connection wait timed out', 'TimeoutError')); }, 120000);
      window.addEventListener('online', online, { once: true }); signal?.addEventListener('abort', abort, { once: true });
      if (signal?.aborted) abort();
    });
  }
  function trackBody(response, write) {
    // fetch resolves at the response headers. Keep feedback during slow bodies
    // and JSON parsing too, without changing Response/stream semantics.
    for (const method of ['json', 'text', 'blob', 'arrayBuffer', 'formData']) {
      const read = response[method].bind(response);
      try { Object.defineProperty(response, method, { configurable: true, value: (...args) => run(() => read(...args), undefined, { write }) }); } catch { /* a frozen Response retains the normal flow */ }
    }
    return response;
  }
  // Some browser transports acknowledge abort late. Release the caller on the
  // deadline even if native fetch or its body reader has not rejected yet.
  function untilAborted(task, signal) {
    return new Promise((resolve, reject) => {
      const abort = () => reject(signal.reason || new DOMException('Aborted', 'AbortError'));
      if (signal.aborted) abort();
      else signal.addEventListener('abort', abort, { once: true });
      task.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
    });
  }
  async function request(input, options = {}, policy = {}) {
    let url;
    try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); } catch { return nativeFetch(input, options); }
    if (url.origin !== location.origin) return nativeFetch(input, options);
    const method = String(options.method || input?.method || 'GET').toUpperCase();
    const read = method === 'GET' || method === 'HEAD';
    const background = /^\/api\/(?:classroom\/sessions|active-(?:whiteboard|buzzer)-sessions|games\/rooms|(?:game|tower-defense)\/sessions|pet\/(?:access|pvp\/status|brawl\/pvp\/status)|buzzer\/sessions)$/.test(url.pathname);
    const safeRetry = read && /^\/api\//.test(url.pathname) && !options.keepalive && !background;
    const api = /^\/api\//.test(url.pathname) && !options.keepalive;
    const watchesAccess = url.pathname === '/api/pet/access' && url.searchParams.has('watch');
    const timeoutMs = policy.timeoutMs || (background && !watchesAccess ? 8000 : read ? 15000 : 60000);
    const retries = policy.retries ?? 3;
    const signal = options.signal || input?.signal;
    // Streaming consumers must be able to own their connection lifetime.
    const direct = () => {
      // A Request that already carries a body cannot be re-addressed safely.
      const target = (read || !(input instanceof Request)) && !options.keepalive && window.BuiNetwork.backupUrl(url, !api);
      if (!target || (!api && !read)) return [input, options];
      return [target, { ...options, method, headers: options.headers || input?.headers, credentials: 'include', mode: 'cors' }];
    };
    if (new Headers(options.headers || input?.headers).get('Accept')?.includes('text/event-stream')) return nativeFetch(...direct());
    const showStatus = !background && policy.showStatus !== false;
    const done = showStatus ? begin(undefined, { write: !read }) : () => {};
    try {
      for (let attempt = 0; ; attempt++) {
        if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
        if (safeRetry) await waitForConnection(signal);
        const controller = new AbortController();
        const abort = () => controller.abort(signal?.reason);
        signal?.addEventListener('abort', abort, { once: true });
        let timedOut = false, rerouted = false, release;
        // Reads still waiting on the stuck host start again on the backup. A
        // write may already have been accepted, so it is never sent twice here.
        const switched = new Promise((_, reject) => { release = reject; });
        switched.catch(() => {});
        const onRoute = event => {
          if (!event.detail.backup || !read || options.keepalive || !window.BuiNetwork.backupUrl(url, !api)) return;
          rerouted = true;
          const reason = new DOMException('Switched connection', 'AbortError');
          controller.abort(reason); release(reason);
        };
        if (!window.BuiNetwork.usingBackup()) window.addEventListener('buio:route', onRoute, { once: true });
        const early = watchesAccess ? null : setTimeout(window.BuiNetwork.checkRoute, window.BuiNetwork.patience);
        const timeout = api ? setTimeout(() => { timedOut = true; controller.abort(new DOMException('Request timed out', 'TimeoutError')); }, timeoutMs) : null;
        let retryDelay;
        try {
          const [target, settings] = direct();
          const fetching = nativeFetch(target, { ...settings, signal: api ? controller.signal : signal });
          let response = api ? await untilAborted(fetching, controller.signal) : await Promise.race([fetching, switched]);
          // Headers are not a completed JSON read. Keep the same deadline and
          // caller cancellation alive through a stalled or truncated body.
          if (api && response.headers.get('Content-Type')?.includes('json') && method !== 'HEAD') {
            const bytes = await untilAborted(response.arrayBuffer(), controller.signal);
            if (bytes.byteLength && (response.ok || transientStatuses.has(response.status))) JSON.parse(new TextDecoder().decode(bytes));
            const original = response;
            response = new Response([204,205,304].includes(original.status) ? null : bytes,
              { status: original.status, statusText: original.statusText, headers: original.headers });
            for (const property of ['url', 'redirected', 'type']) {
              try { Object.defineProperty(response, property, { value: original[property] }); } catch {}
            }
          }
          if (!safeRetry || !transientStatuses.has(response.status) || attempt >= retries) return showStatus ? trackBody(response, !read) : response;
          const retryAfter = response.headers.get('Retry-After');
          const seconds = Number(retryAfter);
          const indicated = retryAfter ? (Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retryAfter) - Date.now()) : 0;
          retryDelay = Math.max(600 * 2 ** attempt, Math.min(12000, Number.isFinite(indicated) ? Math.max(0, indicated) : 0));
          try { await response.body?.cancel(); } catch { /* response already consumed */ }
        } catch (error) {
          // Safari can discard AbortSignal.reason when a body read is aborted.
          if (signal?.aborted) throw signal.reason || error;
          if (rerouted) { attempt--; continue; }
          if (timedOut) error = new DOMException('Request timed out', 'TimeoutError');
          if (!safeRetry || signal?.aborted || attempt >= retries) throw error;
          retryDelay = 600 * 2 ** attempt;
        } finally {
          clearTimeout(timeout); clearTimeout(early);
          window.removeEventListener('buio:route', onRoute); signal?.removeEventListener('abort', abort);
        }
        await wait(retryDelay + Math.random() * 200, signal);
      }
    } finally { done(); }
  }
  function sharedRequest(input, options = {}, policy = {}) {
    let url;
    try { url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href); }
    catch { return request(input, options, policy); }
    const method = String(options.method || input?.method || 'GET').toUpperCase();
    if (url.origin !== location.origin) return request(input, options, policy);
    // Share concurrent bootstrap/identity reads within this page, never a
    // completed response or another account's session. Writes end the batch.
    if (!['GET', 'HEAD'].includes(method)) {
      reads.clear();
      return request(input, options, policy).finally(() => reads.clear());
    }
    const shared = /^\/api\/(?:auth\/me|pet\/(?:bootstrap|brawl\/catalog)|classroom\/sessions|homework\/meta)$/.test(url.pathname);
    if (!shared || options.signal || input?.signal) return request(input, options, policy);
    const key = JSON.stringify([url.href, method, options.credentials || 'same-origin', options.cache,
      [...new Headers(options.headers || input?.headers).entries()].sort(), policy]);
    let pending = reads.get(key);
    if (!pending) {
      pending = request(input, options, policy).finally(() => { if (reads.get(key) === pending) reads.delete(key); });
      reads.set(key, pending);
    }
    return pending.then(response => response.clone());
  }
  // Safe API reads have already used their bounded retries. A recovery panel
  // waits for an explicit action instead of continually polling a failed page.
  function recover(error, retry, target, { automatic = false } = {}) {
    const host = typeof target === 'string' ? document.querySelector(target) : target;
    const destination = host || document.body;
    if (!destination) return;
    recoveries.get(destination)?.();
    const panel = document.createElement('div'); panel.className = 'buio-loading-panel' + (host ? '' : ' buio-loading-floating');
    panel.setAttribute('role', 'status'); panel.setAttribute('aria-live', 'polite');
    const spinner = document.createElement('span'); spinner.className = 'buio-spinner'; spinner.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('span'); copy.className = 'buio-loading-copy';
    const title = document.createElement('strong'), detail = document.createElement('small'); copy.append(title, detail);
    title.textContent = say('正在準備內容…', 'Preparing your content…');
    const defaultDetail = say('連線較慢，請稍候或再試一次。', 'Please wait, or try again.');
    detail.textContent = unreachable && navigator.onLine ? unreachableAdvice() : defaultDetail;
    panel.buioAdvice = () => { if (!detail.dataset.fixed) detail.textContent = unreachable && navigator.onLine ? unreachableAdvice() : defaultDetail; };
    const button = document.createElement('button'); button.type = 'button'; button.textContent = say('再試一次', 'Try again');
    panel.append(spinner, copy, button);
    if (host) host.replaceChildren(panel); else destination.append(panel);
    let timer, attempts = 0, pending = false, closed = false;
    const close = () => { closed = true; clearTimeout(timer); panels.delete(panel); panel.remove(); if (recoveries.get(destination) === close) recoveries.delete(destination); window.removeEventListener('online', online); };
    const tryAgain = async () => {
      if (pending || closed) return;
      clearTimeout(timer);
      if (!panel.isConnected) { close(); return; }
      if (typeof retry !== 'function') { reload(); return; }
      pending = true; button.disabled = true;
      try { await retry(); close(); }
      catch (nextError) { error = nextError; attempts++; schedule(); }
      finally { pending = false; button.disabled = false; }
    };
    const schedule = () => {
      if (!automatic || closed || attempts >= 3 || !navigator.onLine || document.hidden) return;
      const code = Number(error?.status || error?.statusCode || 0);
      if (code && !transientStatuses.has(code)) return;
      timer = setTimeout(tryAgain, Math.min(30000, 2000 * 2 ** attempts));
    };
    const online = () => { if (automatic && typeof retry === 'function') void tryAgain(); };
    const code = Number(error?.status || error?.statusCode || 0);
    if (code === 401 || code === 403) {
      automatic = false;
      title.textContent = say('請重新登入以繼續', 'Please sign in to continue');
      detail.textContent = ''; detail.dataset.fixed = ''; button.textContent = say('返回登入', 'Sign in'); button.onclick = () => { location.href = '/'; };
    } else button.onclick = tryAgain;
    // Only a reload was on offer, so once the page is working after all there is nothing left to ask.
    panel.buioReloadOnly = !host && typeof retry !== 'function' && code !== 401 && code !== 403;
    recoveries.set(destination, close); panels.set(panel, close); window.addEventListener('online', online);
    if (typeof retry === 'function') schedule();
    return close;
  }
  // For a page that has just finished opening: clears what an earlier failed file left behind.
  function settle() { for (const [panel, close] of [...panels]) if (panel.buioReloadOnly) close(); }
  function refreshPanels() { for (const panel of panels.keys()) panel.buioAdvice?.(); }
  function notify(message) {
    if (!technical.test(String(message || ''))) return false;
    // A write may already have committed. Keep the form and let the existing
    // retry/outbox flow decide what to send; never replay or reload it here.
    const panel = document.createElement('div'); panel.className = 'buio-loading-panel buio-loading-floating';
    panel.setAttribute('role', 'status');
    const spinner = document.createElement('span'); spinner.className = 'buio-spinner'; spinner.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span'); text.textContent = say('正在等候連線，請保留此頁再試一次。', 'Waiting for a connection. Keep this page and try again.');
    const close = document.createElement('button'); close.type = 'button'; close.textContent = say('知道了', 'OK'); close.onclick = () => panel.remove();
    document.querySelectorAll('[data-buio-network-notice]').forEach(node => node.remove());
    panel.dataset.buioNetworkNotice = ''; panel.append(spinner, text, close); document.body.append(panel);
    return true;
  }
  function decorate(node) {
    if (!node || node.nodeType !== 1 || node.closest?.('#buio-loading-status,.buio-loading-panel,.boot-screen')) return;
    const errorField = '[class*="error"],[class*="Error"],[class*="warning"],[class*="Warning"],[id$="Error"],[id$="-error"],[role="alert"]';
    const candidates = [node, ...node.querySelectorAll('[class*="loading"],[data-i18n],[data-bui-loading],' + errorField)];
    for (const element of candidates) {
      if (element.childElementCount && !element.hasAttribute('data-bui-loading')) element.classList.remove('buio-loading-inline');
      if (element.childElementCount || element.matches('script,style,input,textarea,option,select,[data-auth-feedback]')) continue;
      if (element.matches(errorField) && technical.test(element.textContent)) {
        element.textContent = say('正在等候連線，請保留此頁再試一次。', 'Waiting for a connection. Keep this page and try again.');
        element.classList.remove('error'); element.setAttribute('role', 'status'); element.setAttribute('data-bui-waiting', '');
      } else if (!loadingText.test(element.textContent.trim())) element.removeAttribute('data-bui-waiting');
      element.classList.toggle('buio-loading-inline', loadingText.test(element.textContent.trim()) || element.hasAttribute('data-bui-loading'));
    }
  }
  function ready() { bootDone?.(); bootDone = null; }
  window.BuiLoading = { begin, run, watchScene, fetch: sharedRequest, recover, settle, notify, ready, isTechnical: value => technical.test(String(value?.message || value || '')) };
  window.fetch = sharedRequest;
  let bootDone = begin(say('正在準備畫面…', 'Preparing the page…'));
  window.addEventListener('load', ready, { once: true });
  window.addEventListener('offline', () => { offlineDone ||= begin(say('正在等候網絡連線…', 'Waiting for a connection…')); });
  window.addEventListener('online', () => { offlineDone?.(); offlineDone = null; });
  window.addEventListener('pagehide', () => { jobs.clear(); renderStatus(); });
  window.addEventListener('error', event => {
    const tag = event.target;
    if (!tag?.matches?.('script[src]:not([data-bui-optional]),link[rel="stylesheet"]')) return;
    const address = tag.src || tag.href;
    const own = window.BuiNetwork?.ownAsset ? window.BuiNetwork.ownAsset(address) : (() => {
      try { const url = new URL(address, location.href); return url.origin === location.origin && !url.pathname.startsWith('/cdn-cgi/'); }
      catch { return false; }
    })();
    if (!own) return;
    ready(); recover(new Error('Resource loading'), undefined);
  }, true);
  window.addEventListener('unhandledrejection', event => { if (technical.test(String(event.reason?.message || ''))) recover(event.reason); });
  let setupDone = false;
  const setup = () => {
    if (setupDone || !document.body) return;
    setupDone = true;
    mountStatus(); renderStatus(); decorate(document.body);
    new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') decorate(record.target.parentElement);
        else { decorate(record.target); for (const node of record.addedNodes) decorate(node); }
      }
      for (const [panel, close] of panels) if (!panel.isConnected) close();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) setup(); else {
    // A deferred module may take a long time to download before DOMContentLoaded.
    // Mount as soon as the parser creates body, while that download continues.
    const bodyObserver = new MutationObserver(() => { if (document.body) { bodyObserver.disconnect(); setup(); } });
    bodyObserver.observe(document.documentElement, { childList: true });
    document.addEventListener('DOMContentLoaded', setup, { once: true });
  }
  const nativeAlert = window.alert.bind(window);
  window.alert = message => { if (!notify(message)) nativeAlert(message); };
})();
