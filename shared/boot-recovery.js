'use strict';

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
    let appReady = false, unreachable = false;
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
      const controller = new AbortController();
      let timer;
      const expired = new Promise(resolve => { timer = setTimeout(() => { controller.abort(); resolve('timeout'); }, 4000); });
      const attempt = fetch('/health/live?probe=' + Date.now(), { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
        .then(res => res.arrayBuffer().then(() => res.ok ? 'ok' : 'error'), () => controller.signal.aborted ? 'timeout' : 'error');
      Promise.race([attempt, expired]).then(probe => {
        clearTimeout(timer);
        save({ ...event, probe, probeMs: Math.round(performance.now() - started) });
        if (probe !== 'ok' && navigator.onLine && !appReady) {
          unreachable = true;
          message.textContent = advice;
        }
      });
    }
    const deadline = setTimeout(() => {
      message.textContent = stalled;
      retry.hidden = false;
      recordStall();
    }, 7000);
    function finish() {
      if (!appReady) return;
      clearTimeout(deadline);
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
      window.stop();
      url.searchParams.set('_reload', Date.now());
      location.replace(url);
    });
  })();
</script>`;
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

module.exports = { recoveryDocument };
