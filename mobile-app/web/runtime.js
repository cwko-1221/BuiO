// Put into every page of the platform by the app, before the page's own code.
// It owns only what belongs to the shell: safe areas, readable fields, the phone's
// position and status bar, the touch of the phone, and the question about AI services.
// How a page looks on a phone is decided by the server (shared/app-ui), not here.
(function () {
  'use strict';
  // Never inside a frame of a page (an AI game, a slide show). Android can only be told the address, not the frame.
  if (window.top !== window || window.BuiOMobile) return;
  const VERSION = '0.0.0'; // written by scripts/prepare.mjs from mobile.config.json
  const ios = Boolean(window.webkit?.messageHandlers);
  // iOS takes objects. Android's channel, which exists only on the platform's own addresses, takes text.
  const post = (channel, message) => {
    try {
      if (ios) return window.webkit.messageHandlers[channel]?.postMessage(message);
      return window[channel]?.postMessage?.(JSON.stringify(message));
    } catch { return undefined; }
  };
  const settings = ios && Boolean(window.webkit.messageHandlers.buioNative);
  Object.defineProperty(window, 'BuiOMobile', { value: Object.freeze({
    platform: ios ? 'ios' : 'android', version: VERSION, viewport: 'edge-to-edge',
    /** 'tap', 'success', 'warning' or 'error'. */
    haptic: kind => { post('buioNative', { haptic: String(kind || 'tap') }); },
    // Pages show their row for the app's own settings only where this exists.
    ...(settings ? {
      openSettings: () => { post('buioNative', { open: 'settings' }); },
      openDemo: () => { post('buioNative', { demo: 'open' }); },
      openSchool: () => { post('buioNative', { demo: 'school' }); }
    } : {})
  }), writable: false });
  // A web view has no printing of its own: the shell opens the system's print window for the page as it stands.
  if (settings || (!ios && window.buioNative)) {
    window.print = () => { post('buioNative', { print: String(document.title || '').trim().slice(0, 120) }); };
  }
  /* BUIO_PRACTICE */
  const store = settings || (!ios && window.buioNative) ? buioStore(post) : null;
  // The page for "no connection" comes with the app and looks after itself.
  if (location.protocol === 'capacitor:' || /\/offline\.html$/.test(location.pathname)) {
    if (store) Object.defineProperty(window, 'BuiOStore', { value: store });
    return;
  }
  /* BUIO_PRESENTATION */
  const mobileCSS = /* BUIO_MOBILE_CSS */ '';
  let nativeInsets;
  const applyInsets = insets => {
    nativeInsets = insets;
    if (!document.documentElement) return;
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      const value = Number(insets[edge]);
      if (Number.isFinite(value) && value >= 0) document.documentElement.style.setProperty('--buio-safe-' + edge, value + 'px');
    }
  };
  Object.defineProperty(window, 'BuiOApplyInsets', { value: applyInsets });
  const setupLayout = () => {
    if (!document.documentElement || !document.head) return false;
    const root = document.documentElement;
    root.setAttribute('data-buio-app', ios ? 'ios' : 'android');
    if (nativeInsets) applyInsets(nativeInsets);
    root.setAttribute('data-buio-page', /^\/(?:index\.html)?$/.test(location.pathname) ? 'hub' : 'module');
    const section = (location.pathname.split('/')[1] || '').replace(/\.html$/, '');
    root.setAttribute('data-buio-module', ['math', 'login', 'quiz', 'dashboard', 'teacher-topics', 'tag-picker'].includes(section) ? 'math' : section);
    // Keep text zoom available; remove old scale caps on learning pages.
    // Backgrounds cover the glass; controls use the CSS system-safe insets.
    let viewports = [...document.querySelectorAll('meta[name="viewport"]')];
    if (!viewports.length) {
      const viewport = document.createElement('meta');
      viewport.name = 'viewport';
      document.head.append(viewport);
      viewports = [viewport];
    }
    const content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    for (const viewport of viewports) if (viewport.content !== content) viewport.content = content;
    if (!document.getElementById('buio-mobile-layout')) {
      const style = document.createElement('style');
      style.id = 'buio-mobile-layout';
      style.textContent = mobileCSS;
      document.head.append(style);
    }
    return true;
  };
  // At document start <head> may not exist yet. Watch only the initial parse;
  // do not observe the changing game DOM for the lifetime of a match.
  const layoutObserver = new MutationObserver(setupLayout);
  layoutObserver.observe(document, { childList: true, subtree: true });
  setupLayout();
  const formSelector = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),select,textarea';
  const processedSheets = new WeakSet();
  const rewriteSafeAreas = sheet => {
    if (!sheet || processedSheets.has(sheet)) return;
    try {
      const visit = rules => {
        for (const rule of rules) {
          if (rule.cssRules) visit(rule.cssRules);
          if (!rule.style) continue;
          const value = rule.style.cssText;
          if (!value.includes('env(safe-area-inset-')) continue;
          // Pending-substitution shorthands can return empty longhand values
          // in WebKit. Rewrite the declaration block, preserving our own env
          // defaults so they never become self-referencing CSS variables.
          const defaults = ['top', 'right', 'bottom', 'left'].map(edge => {
            const property = '--buio-safe-' + edge;
            return [property, rule.style.getPropertyValue(property), rule.style.getPropertyPriority(property)];
          });
          rule.style.cssText = value.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,\s*([^)]*))?\)/g,
            (_, edge, fallback) => 'var(--buio-safe-' + edge + ',' + (fallback || '0px') + ')');
          for (const [property, original, priority] of defaults) if (original) rule.style.setProperty(property, original, priority);
        }
      };
      visit(sheet.cssRules); processedSheets.add(sheet);
    } catch { /* Cross-origin sheets keep their normal browser behavior. */ }
  };
  const fitFormField = field => {
    if (field?.matches(formSelector) &&
        parseFloat(getComputedStyle(field).fontSize) < 16) {
      field.style.setProperty('font-size', '16px', 'important');
    }
  };
  const finishLayout = () => {
    setupLayout();
    const statusShield = document.createElement('div');
    statusShield.setAttribute('data-buio-status-shield', '');
    statusShield.setAttribute('aria-hidden', 'true');
    document.body.append(statusShield);
    const style = document.getElementById('buio-mobile-layout');
    // Preserve each module's authored spacing while adding system safe areas.
    // Read once after its stylesheets load, before enabling document insets.
    [...document.styleSheets].forEach(rewriteSafeAreas);
    const insetValues = {};
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      insetValues[edge] = document.documentElement.style.getPropertyValue('--buio-safe-' + edge);
      document.documentElement.style.setProperty('--buio-safe-' + edge, '0px');
    }
    style.disabled = true;
    const bodyStyle = getComputedStyle(document.body);
    for (const edge of ['Top', 'Right', 'Bottom', 'Left']) {
      document.documentElement.style.setProperty('--buio-body-pad-' + edge.toLowerCase(), bodyStyle['padding' + edge]);
    }
    style.disabled = false;
    for (const edge of ['top', 'right', 'bottom', 'left']) {
      if (insetValues[edge]) document.documentElement.style.setProperty('--buio-safe-' + edge, insetValues[edge]);
      else document.documentElement.style.removeProperty('--buio-safe-' + edge);
    }
    document.querySelectorAll(formSelector).forEach(fitFormField);
    layoutObserver.disconnect();
    new MutationObserver(records => {
      for (const record of records) {
        const nodes = [record.target, ...record.addedNodes];
        for (const node of nodes) {
          if (node.tagName === 'STYLE') { processedSheets.delete(node.sheet); rewriteSafeAreas(node.sheet); }
          if (node.tagName === 'LINK' && node.rel === 'stylesheet') {
            rewriteSafeAreas(node.sheet);
            node.addEventListener('load', () => { processedSheets.delete(node.sheet); rewriteSafeAreas(node.sheet); }, { once: true });
          }
        }
      }
    }).observe(document.head, { childList: true, subtree: true });
    watchPresentation();
    void ask(document.documentElement.getAttribute('data-buio-module'));
    if (document.documentElement.getAttribute('data-buio-module') === 'pet') {
      const attach = () => {
        const shell = document.querySelector('.pet-shell');
        if (shell) setupFloatingSticks(shell);
        return Boolean(shell || document.querySelector('.teacher-shell'));
      };
      if (!attach()) {
        const bootObserver = new MutationObserver(() => { if (attach()) bootObserver.disconnect(); });
        bootObserver.observe(document.body, { childList: true, subtree: true });
      }
    }
  };
  function setupFloatingSticks(shell) {
    let active;
    const ignoredPointers = new Set();
    const reset = (release = false) => {
      if (!active) return;
      const { stick, id, transform, transition } = active; active = undefined;
      for (const [name, saved] of [['transform', transform], ['transition', transition]]) {
        if (saved.value) stick.style.setProperty(name, saved.value, saved.priority);
        else stick.style.removeProperty(name);
      }
      stick.removeAttribute('data-buio-floating-stick');
      if (release && stick.hasPointerCapture(id)) stick.releasePointerCapture(id);
    };
    // A transparent pseudo-element belongs to the real stick. Therefore the
    // original controller receives a real, capturable pointer, not a synthetic
    // event or a second input implementation. Recenter before its handler runs.
    document.addEventListener('pointerdown', event => {
      ignoredPointers.delete(event.pointerId);
      const stick = event.target.closest?.('[data-stick]');
      if (!stick || !shell.contains(stick) || event.button !== 0) return;
      if (active) {
        if (active.id !== event.pointerId) { ignoredPointers.add(event.pointerId); event.preventDefault(); event.stopImmediatePropagation(); }
        return;
      }
      const rect = stick.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const saved = name => ({ value: stick.style.getPropertyValue(name), priority: stick.style.getPropertyPriority(name) });
      active = { stick, id: event.pointerId, transform: saved('transform'), transition: saved('transition') };
      const base = getComputedStyle(stick).transform;
      stick.style.setProperty('transition', 'none', 'important');
      stick.style.setProperty('transform', 'translate(' + (event.clientX - rect.left - rect.width / 2) + 'px,' +
        (event.clientY - rect.top - rect.height / 2) + 'px)' + (base === 'none' ? '' : ' ' + base), 'important');
      stick.setAttribute('data-buio-floating-stick', '');
    }, true);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      document.addEventListener(type, event => {
        if (ignoredPointers.has(event.pointerId)) {
          // Touch pointers have implicit capture even when their down handler
          // is suppressed. Ignore both up and the following lost-capture event.
          if (type === 'lostpointercapture') ignoredPointers.delete(event.pointerId);
          event.preventDefault(); event.stopImmediatePropagation(); return;
        }
        if (active?.id === event.pointerId) reset();
      }, true);
    }
    addEventListener('blur', () => reset(true));
    addEventListener('resize', () => reset(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(true); });
    new MutationObserver(records => {
      if (!active) return;
      if (!active.stick.isConnected || records.some(record => [...record.addedNodes].some(node => node.nodeType === Node.ELEMENT_NODE &&
          (node.matches('.brawl-modal,.brawl-story-overlay') ||
           node.querySelector('.brawl-modal,.brawl-story-overlay'))))) reset(true);
    }).observe(shell, { childList: true, subtree: true });
  }
  // Whole-screen pages place their own controls inside the safe areas; other pages are
  // moved below the status bar by mobile.css.
  let sent = '';
  function updatePresentation(again) {
    if (!document.body) return;
    const root = document.documentElement, module = root.getAttribute('data-buio-module');
    const message = buioPresentation({
      play: root.getAttribute('data-app-play'), dark: root.getAttribute('data-app-dark'), stay: root.getAttribute('data-app-stay'),
      bar: getComputedStyle(root).getPropertyValue('--app-bar-color'),
      awake: ['whiteboard', 'buzzer', 'quiz-mode'].includes(module) // held up in class, seldom touched
    });
    const fullscreen = message.immersive || ['pet', 'science-lab', 'whiteboard'].includes(module) || Boolean(document.querySelector('#gameCanvas'));
    root.setAttribute('data-buio-layout', fullscreen ? 'fullscreen' : 'document');
    root.setAttribute('data-buio-immersive', String(message.immersive));
    root.style.setProperty('--buio-chrome-background', message.background);
    const text = JSON.stringify(message);
    if (text === sent && again !== true) return;
    sent = text;
    post('buioLayout', message);
  }
  const watchPresentation = () => {
    updatePresentation(true);
    new MutationObserver(() => updatePresentation()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-app-play', 'data-app-dark', 'data-app-stay'] });
  };

  // ------------------------------------------------- AI and speech services of other companies
  // App Store rule 5.1.2(i): name them and ask before anything personal is sent to them.
  // Asked once for each account and page; the answer is kept by the app, not by the website.
  const ASK = {
    'ai-chat': {
      student: ['文字和你選的相片會經學校伺服器傳給 Cloudflare AI。請先遮蓋姓名和樣貌。相片只供這次提問，不會存入對話。老師可以看到文字及 AI 的回覆。', 'Your text and selected photo go through the school’s server to Cloudflare AI. Cover names and faces first. The photo is for this question only and is not saved in chat. Teachers can read the text and replies.'],
      teacher: ['你輸入的文字、圖片和檔案，會經學校的伺服器傳送給 AI：OpenRouter 及其模型供應商（Z.ai 的 GLM、NVIDIA 的 Nemotron）、Cloudflare，或你自選的 Google。NVIDIA 會保留收到的內容，涉及學生紀錄時不會使用。上網搜尋的字詞會傳送給 Exa。學生姓名會先換成代號。', 'What you type, and the pictures and files you add, go through the school’s server to an AI: OpenRouter and the makers of its models (GLM by Z.ai, Nemotron by NVIDIA), Cloudflare, or Google if you choose it. NVIDIA keeps what it is sent and is not used once pupils’ records are involved. Words you search the web for go to Exa. Pupils’ names are first replaced by codes.']
    },
    'online-homework': {
      student: ['功課的手寫、相片和文字答案，可能會傳送給 Cloudflare 公司的 AI 幫忙批改；朗讀錄音會傳送給 Microsoft Azure 語音服務評分。老師會看到結果。', 'Your handwriting, photos and written answers may go to the AI of a company called Cloudflare, which helps with marking. Recordings of you reading go to Microsoft Azure speech, which gives a score. Your teacher sees the results.'],
      teacher: ['你用 AI 擬題時，題目要求和上載的教材會傳送給 OpenRouter 及其模型供應商（Z.ai 的 GLM、NVIDIA 的 Nemotron）、Cloudflare，或你自選的 Google。NVIDIA 會保留收到的內容，所以教材中不要有學生的個人資料。用 AI 幫忙批改時，學生的答案和相片只會傳送給 Cloudflare。朗讀文字和學生錄音會傳送給 Microsoft Azure 語音服務。', 'When you use AI to write homework, your request and the material you upload go to OpenRouter and the makers of its models (GLM by Z.ai, Nemotron by NVIDIA), to Cloudflare, or to Google if you choose it. NVIDIA keeps what it is sent, so leave pupils’ personal details out of the material. When AI helps with marking, pupils’ answers and photos go to Cloudflare only. Text to be read aloud and pupils’ recordings go to Microsoft Azure speech.']
    },
    chinese: {
      student: ['你的朗讀錄音會傳送給 Microsoft Azure 語音服務評分，並存放在學校的資料庫，讓老師聽回。', 'Recordings of you reading go to Microsoft Azure speech, which gives a score. They are kept in the school’s database so that your teacher can listen.'],
      teacher: ['學生的朗讀錄音會傳送給 Microsoft Azure 語音服務評分，並存放在學校的資料庫。', 'Pupils’ recordings go to Microsoft Azure speech, which gives a score. They are kept in the school’s database.']
    }
  };
  // 「AI救救我」 (shared/rescue.js) is one button on pages that otherwise need no question: asked when it is first pressed.
  // What it sends is checked in tests/consent.test.mjs: a picture of the exercise as it stands, with the pupil's work.
  const RESCUE = ['「AI救救我」大部分提示由這部裝置提供，不用傳圖。未能辨認的純文字數學題，只會把已遮蓋姓名的題目文字傳給 Cloudflare AI 分析數量關係，不會傳送學生答案或圖片。聆聽、默書和交相片的題目都不會傳圖。需要 AI 看圖時，App 會把科目、語言和一張圖傳到學校平台。平台可能分兩次把圖交給 Cloudflare 的 AI，先讀算式，再按檢查結果給提示。圖中可能有題目、插圖、閱讀文章、你的答案、步驟和計算紙上的筆跡。圖中的姓名不會遮住，請不要寫姓名。', 'Most hints are made on this device without sending a picture. For an unrecognised text-only maths problem, only the veiled question text (never the pupil’s answer or a picture) is sent to Cloudflare AI to analyse the mathematical relationship. No picture is sent for listening, dictation or photo questions. When AI Help needs a picture, the app sends the subject, language and one picture to the school platform. The platform may send it twice to Cloudflare AI, to read sums and give hints based on the checks. The picture may show the question, illustrations, reading passage, your answer, working and marks on your scratch paper. Names in the picture are not hidden. Please do not write names.'];
  ASK.rescue = { student: RESCUE, teacher: RESCUE };
  const waiting = new Map();
  Object.defineProperty(window, 'BuiOAnswer', { value: (id, value) => { waiting.get(id)?.(value === true); } });
  const memory = {
    async read(key) {
      if (settings) return new Promise(done => {
        const id = waiting.size + 1;
        waiting.set(id, done);
        post('buioNative', { consent: 'read', key, id });
        setTimeout(() => done(false), 3000);
      });
      try { return localStorage.getItem('buio-consent:' + key) === '1'; } catch { return false; }
    },
    write(key) {
      if (settings) { post('buioNative', { consent: 'give', key }); return; }
      try { localStorage.setItem('buio-consent:' + key, '1'); } catch { /* asked again next time */ }
    }
  };
  // Raise this when a company is added or the words change: everybody is then asked again.
  const ASKED = 'v3:';
  /** The signed-in account, null when nobody is signed in, or undefined when the platform did not say in time. */
  let platformTime = NaN; // by the platform's clock, when it last answered
  async function whoIsHere() {
    try {
      const answer = await fetch('/api/auth/me', { credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(6000) });
      platformTime = Date.parse(answer.headers.get('date'));
      if (answer.status === 401 || answer.status === 403) return null;
      if (!answer.ok) return undefined;
      const { student } = await answer.json();
      return student?.id ? student : null;
    } catch { return undefined; }
  }
  /** Resolves to true once this account has agreed, to false after a "no" (which leads home, unless `stay`). */
  const ask = (module, { stay = false } = {}) => new Promise(answered => { void question(module, stay, answered); });
  async function question(module, stay, answered) {
    const words = ASK[module];
    if (!words || !(settings || window.buioNative)) return answered(true); // only in the app itself
    const make = (tag, name, text) => { const node = document.createElement(tag); if (name) node.className = name; if (text) node.textContent = text; return node; };
    // Nothing on the page can be touched before the answer is known.
    const dialog = make('dialog', 'buio-consent');
    let settled = false;
    const finish = (agreed = true) => { settled = true; dialog.close(); dialog.remove(); answered(agreed); };
    dialog.setAttribute('data-buio-consent', 'checking');
    dialog.setAttribute('aria-busy', 'true');
    dialog.addEventListener('cancel', event => event.preventDefault());
    // Pressing Escape again and again closes a dialog all the same.
    dialog.addEventListener('close', () => { if (!settled && dialog.isConnected) dialog.showModal(); });
    for (const type of ['click', 'pointerdown', 'touchstart']) dialog.addEventListener(type, event => event.stopPropagation());
    document.body.append(dialog);
    dialog.showModal();
    const account = await whoIsHere();
    if (account === null) return finish(); // the page itself leads to the login
    const key = account && (module === 'rescue' ? 'v5:' : module === 'ai-chat' && account.role === 'student' ? 'v4:' : ASKED) + module + ':' + account.id;
    if (key && await memory.read(key)) return finish();
    const english = String(account?.language || document.documentElement.lang).startsWith('en'), say = (zh, en) => english ? en : zh;
    dialog.lang = say('zh-HK', 'en');
    const title = make('h2', '', say('使用前請先看看', 'Before you start')); title.id = 'buio-consent-title'; dialog.setAttribute('aria-labelledby', title.id);
    const yes = make('button', 'buio-consent-yes', say('同意並繼續', 'Agree and continue')), no = make('button', 'buio-consent-no', stay ? say('不同意', 'Do not agree') : say('不同意，返回首頁', 'Do not agree, go home'));
    // Always in sight: on a small phone the text moves under them.
    const foot = make('div', 'buio-consent-foot'); foot.append(yes, no);
    const more = make('a', '', say('私隱政策', 'Privacy policy')); more.href = '/privacy';
    // Without an account the app cannot tell whose answer this is: both texts are shown, and the answer counts for this visit only.
    const parts = words.student === words.teacher ? [words.student[english ? 1 : 0]] : account ? [words[account.role === 'student' ? 'student' : 'teacher'][english ? 1 : 0]]
      : [say('學生：', 'Pupils: ') + words.student[english ? 1 : 0], say('老師：', 'Teachers: ') + words.teacher[english ? 1 : 0]];
    dialog.append(title, ...parts.map(part => make('p', '', part)),
      make('p', '', say('請不要輸入電話、地址或身份證號碼。', 'Do not type phone numbers, addresses or identity card numbers.')),
      make('p', 'buio-consent-small', say('如不同意，仍可使用平台的其他部分。之後可在 App 設定收回同意。', 'You can still use the rest of the platform if you do not agree. You can take this back later in the app’s settings.')), more, foot);
    yes.type = no.type = 'button';
    yes.addEventListener('click', () => { if (key) memory.write(key); finish(); });
    no.addEventListener('click', () => { if (stay) finish(false); else location.assign('/'); });
    dialog.setAttribute('data-buio-consent', '');
    dialog.removeAttribute('aria-busy');
    yes.focus({ preventScroll: true });
  }
  let rescue = false;
  document.addEventListener('click', event => {
    const button = event.target.closest?.('#buio-rescue .launch');
    if (!button || rescue || button.getAttribute('aria-expanded') === 'true') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void ask('rescue', { stay: true }).then(agreed => {
      if (!agreed) return;
      rescue = true;
      if (button.isConnected) button.click();
    });
  }, true);

  if (store) buioPractice({ store, who: whoIsHere, clock: () => platformTime, hub: /^\/(?:index\.html)?$/.test(location.pathname) });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', finishLayout, { once: true });
  else finishLayout();
  // Dynamic forms need the same minimum before iOS focuses the field. Larger
  // authored text (for example the maths answer box) keeps its original size.
  document.addEventListener('pointerdown', event => fitFormField(event.target.closest?.(formSelector)), true);
  document.addEventListener('focusin', event => fitFormField(event.target), true);
  // Keep the warm web login and home design intact. Inside the iOS app only, add a subtle
  // "Open demo school" switch (and Teacher/Student quick picker on the demo host) for App Review.
  if (settings && location.pathname === '/') {
    const DEMO_HOST = 'buio-review.onrender.com';
    const onDemo = location.hostname === DEMO_HOST;
    const syncDemoLogin = () => {
      const form = document.querySelector('#loginForm'), panel = form?.closest('.login-panel');
      if (!form || !panel) return;
      const english = document.documentElement.lang.startsWith('en');
      const say = (zh, en) => english ? en : zh;
      // Add subtle demo-school switch link alongside Support / Privacy without altering the warm web theme.
      const foot = panel.querySelector('.home-login-foot');
      let switcher = panel.querySelector('[data-buio-demo-switch]');
      if (!switcher) {
        switcher = document.createElement('button');
        switcher.type = 'button';
        switcher.className = 'home-link buio-demo-link';
        switcher.setAttribute('data-buio-demo-switch', '');
        switcher.addEventListener('click', () => {
          post('buioNative', { demo: onDemo ? 'school' : 'open' });
        });
      }
      const label = onDemo
        ? say('示範學校 · 回到正式站', 'Demo school · Return to school')
        : say('進入示範學校', 'Open demo school');
      if (switcher.textContent !== label) switcher.textContent = label;
      if (foot) {
        if (switcher.parentElement !== foot) {
          const oldWrap = switcher.parentElement?.classList.contains('buio-demo-wrap') ? switcher.parentElement : null;
          foot.append(switcher);
          if (oldWrap && !oldWrap.childElementCount) oldWrap.remove();
        }
      } else if (!switcher.parentElement) {
        const wrap = document.createElement('div');
        wrap.className = 'buio-demo-wrap';
        wrap.append(switcher);
        form.after(wrap);
      }
      // On the demo school itself, offer one-tap Teacher / Student selection above the form fields.
      const idInput = form.querySelector('#userIdInput');
      if (onDemo && idInput && !form.querySelector('[data-buio-demo-picker]')) {
        const picker = document.createElement('div');
        picker.className = 'buio-demo-picker';
        picker.setAttribute('data-buio-demo-picker', '');
        picker.setAttribute('role', 'radiogroup');
        picker.setAttribute('aria-label', say('示範帳戶', 'Demo account'));
        const roles = [
          ['REVIEW-TEACHER', say('教師', 'Teacher')],
          ['REVIEW-PUPIL', say('學生', 'Student')]
        ];
        const select = value => {
          idInput.value = value;
          idInput.dispatchEvent(new Event('input', { bubbles: true }));
          for (const btn of picker.querySelectorAll('button')) {
            btn.setAttribute('aria-checked', String(btn.dataset.role === value));
          }
        };
        for (const [roleId, label] of roles) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.setAttribute('role', 'radio');
          btn.dataset.role = roleId;
          btn.textContent = label;
          btn.addEventListener('click', () => select(roleId));
          picker.append(btn);
        }
        form.prepend(picker);
        select(idInput.value.trim().toUpperCase() === 'REVIEW-PUPIL' ? 'REVIEW-PUPIL' : 'REVIEW-TEACHER');
      }
      // If a reviewer types a demo account ID on the school login screen, wake & open the demo school cleanly.
      if (!onDemo && !form.hasAttribute('data-buio-demo-guard')) {
        form.setAttribute('data-buio-demo-guard', '');
        form.addEventListener('submit', event => {
          const id = (form.querySelector('#userIdInput')?.value || '').trim().toUpperCase();
          if (id === 'REVIEW-TEACHER' || id === 'REVIEW-PUPIL') {
            event.preventDefault();
            event.stopImmediatePropagation();
            const pw = form.querySelector('#passwordInput');
            if (pw) pw.value = '';
            post('buioNative', { demo: 'open' });
          }
        }, true);
      }
    };
    let demoPending = false;
    const scheduleDemoSync = () => {
      if (demoPending) return;
      demoPending = true;
      requestAnimationFrame(() => {
        demoPending = false;
        syncDemoLogin();
      });
    };
    const startDemoSync = () => {
      syncDemoLogin();
      const target = document.getElementById('app') || document.body;
      if (target) new MutationObserver(scheduleDemoSync).observe(target, { subtree: true, childList: true });
      new MutationObserver(scheduleDemoSync).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startDemoSync, { once: true });
    else startDemoSync();
    addEventListener('pageshow', scheduleDemoSync);
  }

  const editableTarget = target => {
    const element = target instanceof Element ? target : target?.parentElement;
    return Boolean(element?.closest('input,textarea') || element?.isContentEditable);
  };
  for (const type of ['contextmenu', 'selectstart']) {
    document.addEventListener(type, event => { if (!editableTarget(event.target)) event.preventDefault(); }, true);
  }
  addEventListener('pageshow', event => updatePresentation(event.persisted));
  addEventListener('popstate', () => updatePresentation());
  // A light tick under the finger for tabs, choices and switches.
  document.addEventListener('click', event => {
    if (event.isTrusted && event.target.closest?.('.app-tab,.app-option,.app-segment,[role="tab"],[role="switch"],input[type="checkbox"],input[type="radio"]')) post('buioNative', { haptic: 'tap' });
  }, { capture: true, passive: true });
  // A connection lost on an open page is told by the page itself (shared/app-ui). The app speaks
  // only when a page cannot be loaded at all: offline.html.
})();
