'use strict';

const { createHash } = require('node:crypto');

// Inline the startup panel so a stalled asset cannot hide recovery.
const bootHead = `<style>
  .buio-boot[hidden], .buio-boot [hidden] { display: none !important; }
  .buio-boot {
    position: fixed; inset: 0; z-index: 100000; display: grid; place-content: center; justify-items: center;
    gap: 14px; padding: 24px; background: #f6f8fb; color: #162033;
    font: 16px/1.5 system-ui, sans-serif; text-align: center; visibility: visible;
  }
  .buio-boot:not([hidden]) ~ * { visibility: hidden; }
  .buio-boot p { margin: 0; }
  .buio-boot button {
    min-height: 44px; padding: 9px 18px; border: 1px solid #09626c; border-radius: 8px;
    background: #09626c; color: white; font: inherit; cursor: pointer;
  }
  .buio-boot button:focus-visible { outline: 3px solid #09626c; outline-offset: 3px; }
</style>`;

// Shared by the startup panel and the page guard; plain source, inlined in both.
const connection = `// app. and app2. are the same site on separate connections (shared/loading.js).
    const pair = /^app(2?)\\.(.+)$/.exec(location.hostname);
    const backup = pair ? location.protocol + '//app' + (pair[1] ? '' : '2') + '.' + pair[2] + (location.port ? ':' + location.port : '') : null;
    const arrived = Number(new URLSearchParams(location.search).get('_route')) || 0;
    async function openBackup() {
      const target = new URL(backup + location.pathname + location.search + location.hash);
      target.searchParams.set('_route', Date.now());
      let next = target.href;
      try {
        // A teacher's hold on an open room lives in this tab only (shared/loading.js).
        const session = { ...sessionStorage };
        if (Object.keys(session).length) {
          const reply = await Promise.race([new Promise((_, reject) => setTimeout(reject, 2500)), fetch(backup + '/api/auth/handoff', { method: 'POST', credentials: 'include', cache: 'no-store',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: { session, current: true } }) }).then(res => res.json())]);
          if (reply.ticket) next = backup + '/arrive#' + new URLSearchParams({ ticket: reply.ticket, to: target.pathname + target.search + target.hash });
        }
      } catch {}
      window.stop();
      location.replace(next);
    }
    // The first connection to the backup is new and can itself be lost.
    async function reachBackup() {
      const first = await probe(backup, 3000);
      return first === 'ok' ? first : probe(backup, 3000);
    }
    function probe(origin, limit = backup ? 2500 : 4000) {
      const controller = new AbortController();
      let timer;
      const expired = new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve('timeout'); }, limit); });
      const attempt = fetch(origin + '/health/live?probe=' + Date.now(), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
        .then(res => res.arrayBuffer().then(() => res.ok ? 'ok' : 'error')).catch(() => controller.signal.aborted ? 'timeout' : 'error');
      return Promise.race([attempt, expired]).finally(() => clearTimeout(timer));
    }`;

const pageModules = { 'hub-boot-retry': 'portal', gameHubBootRetry: 'games', quizBootRetry: 'quiz-mode' };
const retryLabels = {
  'hub-boot-retry': ['重新載入平台', 'Reload platform'],
  gameHubBootRetry: ['重新載入大堂', 'Reload game lobby'],
  quizBootRetry: ['重新載入問答', 'Reload quiz'],
};

function bootPanel(id) {
  const [zh, en] = retryLabels[id];
  const module = pageModules[id];
  return `<div id="buio-boot" class="buio-boot">
  <p id="buio-boot-message" role="status">正在載入 BuiO…</p>
  <button id="${id}" type="button" hidden>${zh}</button>
</div>
<script>
  (() => {
    const panel = document.getElementById('buio-boot');
    const message = document.getElementById('buio-boot-message');
    const retry = panel.querySelector('button');
    const url = new URL(location.href);
    let language = url.searchParams.get('lang');
    if (!language) {
      try { language = /(?:^|;\\s*)buiLang=([^;]+)/.exec(document.cookie)?.[1]; } catch {}
    }
    if (!language) {
      try { language = JSON.parse(localStorage.getItem('buiSettings'))?.language; } catch {}
    }
    const english = typeof language === 'string' && /^en/i.test(language);
    const waiting = english ? 'Loading BuiO…' : '正在載入 BuiO…';
    const stalled = english ? 'This page is taking longer to load.' : '這個頁面暫時未能載入。';
    const safari = /Safari\\//.test(navigator.userAgent) && !/(?:Chrom(?:e|ium)|Edg|CriOS|FxiOS|OPR)\\//.test(navigator.userAgent);
    const advice = english
      ? 'BuiO cannot be reached right now. If other websites work, ' + (safari ? 'fully close Safari and open it again.' : 'close the browser and open it again.')
      : '暫時未能連接 BuiO。如其他網站正常，請' + (safari ? '完全關閉 Safari 後再開啟。' : '關閉瀏覽器後再開啟。');
    ${connection}
    let appReady = false, unreachable = false, backupReady = false;
    message.textContent = waiting;
    if (english) retry.textContent = ${JSON.stringify(en)};
    // This inline script runs even when no script file can download. It records
    // whether this tab can reach BuiO at all; shared/loading.js sends the stored
    // incident after the next page that does load.
    function recordStall() {
      if (appReady) return;
      const started = performance.now();
      let id;
      try { id = crypto.randomUUID(); } catch {}
      const navigation = performance.getEntriesByType('navigation')[0];
      const documentId = navigation?.serverTiming?.find(metric => metric.name === 'requestid')?.description;
      if (/^[\\da-f]{8}-[\\da-f]{4}-4[\\da-f]{3}-[89ab][\\da-f]{3}-[\\da-f]{12}$/i.test(documentId || '')) id = documentId;
      if (!id) return;
      const event = { id, at: Date.now(), online: navigator.onLine, browser: safari ? 'safari' : 'other', visibility: document.visibilityState,
        page: ${JSON.stringify(module)}, module: ${JSON.stringify(module)}, screen: 'entry', operation: 'document', phase: 'page', outcome: 'slow',
        elapsedMs: Math.round(started) };
      const key = 'buio:network:v1:' + id + '.page.slow';
      const save = value => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
      if (!navigator.onLine) { save(event); return; }
      save({ ...event, probe: 'pending' });
      const second = backup ? reachBackup() : Promise.resolve();
      probe('').then(async result => {
        const other = result === 'ok' ? undefined : await second;
        const report = { ...event, probe: result, probeMs: Math.round(performance.now() - started), ...(other && { backup: other }) };
        if (result === 'ok' && performance.now() < 7000) {
          // Merely slow so far. It becomes a report only at the usual deadline.
          try { localStorage.removeItem(key); } catch {}
          setTimeout(() => { if (!appReady) save({ ...report, at: Date.now(), elapsedMs: Math.round(performance.now()) }); }, 7000 - performance.now());
          return;
        }
        save(report);
        if (result === 'ok' || !navigator.onLine || appReady) return;
        if (other === 'ok') {
          backupReady = true;
          // This hostname's stored reports cannot be read from the other one.
          fetch(backup + '/api/diagnostics/network', { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: [report] }) })
            .then(res => { if (res.ok) localStorage.removeItem(key); }).catch(() => {});
          // Nothing has started yet, so there is no work to lose. The stamp
          // keeps a page from bouncing between two poor connections.
          if (Date.now() - arrived > 60000) { message.textContent = waiting; setTimeout(() => { if (!appReady) openBackup(); }, 400); }
          return;
        }
        unreachable = true;
        message.textContent = advice;
      });
    }
    // With a second connection available there is no reason to wait out the full
    // deadline before checking this one.
    const early = backup ? setTimeout(recordStall, 3000) : null;
    const deadline = setTimeout(() => {
      message.textContent = stalled;
      retry.hidden = false;
      if (!backup) recordStall();
    }, 7000);
    function finish() {
      if (!appReady) return;
      clearTimeout(deadline); clearTimeout(early);
      panel.hidden = true;
    }
    window.BuiBoot = { ready() { appReady = true; finish(); } };
    retry.addEventListener('click', () => {
      retry.disabled = true;
      message.textContent = waiting;
      setTimeout(() => {
        retry.disabled = false;
        message.textContent = unreachable ? advice : stalled;
      }, 3000);
      if (backupReady) { openBackup(); return; }
      window.stop();
      url.searchParams.set('_reload', Date.now());
      location.replace(url);
    });
  })();
</script>`;
}

// For documents without a startup panel: their own program carries the recovery
// code, so nothing else can act when that program never downloads. It only
// moves a page that has run nothing at all, and only to a working connection.
function pageGuard(module) {
  return `(() => {
    ${connection}
    if (!backup || Date.now() - arrived < 60000) return;
    const idle = () => !window.BuiNetwork && navigator.onLine;
    setTimeout(async () => {
      if (!idle()) return;
      const started = performance.now(), second = reachBackup(), first = await probe('');
      if (first === 'ok' || await second !== 'ok' || !idle()) return;
      const id = performance.getEntriesByType('navigation')[0]?.serverTiming?.find(metric => metric.name === 'requestid')?.description;
      if (id) fetch(backup + '/api/diagnostics/network', { method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: [{ id, at: Date.now(), online: true, page: ${JSON.stringify(module)}, module: ${JSON.stringify(module)},
          operation: 'document', phase: 'page', outcome: 'slow', elapsedMs: Math.round(started), probe: first, probeMs: Math.round(performance.now() - started), backup: 'ok' }] }) }).catch(() => {});
      setTimeout(() => { if (idle()) openBackup(); }, 400);
    }, 3000);
  })();`;
}
const guards = new Map();
// Returns the document plus the source expression its script-src must allow.
function guardedDocument(html, module) {
  if (!guards.has(module)) {
    const script = pageGuard(module);
    guards.set(module, { script, source: "'sha256-" + createHash('sha256').update(script).digest('base64') + "'" });
  }
  const { script, source } = guards.get(module);
  return { html: html.replace('<head>', () => '<head>\n  <script>' + script + '</script>'), source };
}

function recoveryDocument(html, attempt) {
  const document = html.replace('<!-- buio-boot-head -->', bootHead)
    .replace(/<!-- buio-boot:(hub-boot-retry|gameHubBootRetry|quizBootRetry) -->/, (_, id) => bootPanel(id));
  if (typeof attempt !== 'string' || !/^[0-9]{13}$/.test(attempt)) return document;
  // A distinct path also changes the URLs of relative ES module imports.
  return document.replace(/\b(?:src|href)="([^"]+)"/g, (attribute, url) => {
    const [path, query] = url.split('?');
    if (/^\/(?:src\/|portal-assets\/|quiz-mode\/js\/|games\/js\/)/.test(path)) {
      return attribute.replace(url, '/boot-recovery/' + attempt + url);
    }
    if (/^\/(?:shared\/|socket\.io\/socket\.io\.js$|(?:quiz-mode|games)\/css\/)/.test(path)) {
      return attribute.replace(url, path + (query ? '?' + query + '&' : '?') + 'retry=' + attempt);
    }
    return attribute;
  });
}

module.exports = { guardedDocument, recoveryDocument };
