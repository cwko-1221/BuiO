'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

// The iPhone, iPad and Android app shows the same pages as the website and adds
// "BuiOApp/<version>" to its user agent. Modules built on characters owned by
// others are not part of the app, for any account and at any time.
const APP_EXCLUDED_MODULES = Object.freeze(['pokemon-rpg']);

// Parts of a module left out in the same way. Take 'coin-pusher' (推銀仔, a coin game like those in
// arcades) out of this list and the app has it again. Its server routes ask leftOutOfApp(); pages
// are told by data-app-without="…" on <html>. The website always keeps it.
const APP_EXCLUDED_FEATURES = Object.freeze(['coin-pusher']);

const isApp = req => /\bBuiOApp\/\d/.test(req?.get?.('User-Agent') || req?.headers?.['user-agent'] || '');
const leftOutOfApp = (req, feature) => APP_EXCLUDED_FEATURES.includes(feature) && isApp(req);

// Layout for a phone (shared/app-ui). It is added to pages on the way out, only for
// the app, so the website keeps its own layout and a change here reaches every
// phone with the next release of the website, without a new version of the app.
const FOLDER = path.join(__dirname, 'app-ui');
const files = new Map(['app-ui.css', 'app-ui.js', 'pad.css', 'pad.js', ...fs.readdirSync(path.join(FOLDER, 'modules')).filter(name => /\.(?:css|js)$/.test(name)).map(name => 'modules/' + name)]
  .map(name => [name, createHash('sha256').update(fs.readFileSync(path.join(FOLDER, name))).digest('hex').slice(0, 10)]));

// Pages at an address that does not start with their module's name.
const PAGES = { '': 'home', index: 'home', admin: 'ai-chat', login: 'math', quiz: 'math', dashboard: 'math', 'teacher-topics': 'math', 'tag-picker': 'math', 'science-lab-teacher': 'science-lab' };
const sectionOf = page => { const first = page.split('/')[1].toLowerCase().replace(/\.html$/, ''); return Object.hasOwn(PAGES, first) ? PAGES[first] : first.replace(/[^a-z-]/g, ''); };

// Sections with the iPad's own frame (docs/app-release-standard.md, "On an iPad"). The others keep
// the website's layout on an iPad until they are ready for it.
const PAD = new Set(['home', 'homework', 'report', 'games', 'buzzer', 'quiz-mode', 'whiteboard', 'class-games', 'pet', 'multiplication-checklist', 'science-inquiry', 'phonics', 'science-lab', 'game', 'tower-defense', 'arcade',
  'math', 'chinese', 'english', 'online-homework', 'ai-chat']);

// Pages slide in and out as in other apps. Not where a page draws on a large canvas:
// the phone would have to keep a copy of it while the page moves.
const STILL = new Set(['arcade', 'game', 'pet', 'pokemon-rpg', 'science-lab', 'tower-defense', 'whiteboard']);
const SLIDE = '<style>@media (max-width: 640px) and (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>';
// In the frame only what is beside the sidebar changes, softly.
const SLIDE_PAD = '<style>@media ((max-width: 640px) or ((min-width: 641px) and (min-height: 481px))) and (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>';

// Slow-load cover: stays plain warm paper during normal fast navigation so switching pages
// never flashes a logo or spinner; reveals the school crest gently only if loading exceeds 450 ms.
const MARK = 'data:image/webp;base64,' + fs.readFileSync(path.join(FOLDER, 'mark.webp')).toString('base64');
const BOOT = `<style>.buio-boot.buio-boot, #app > .boot-splash.boot-splash { position: fixed; inset: 0; z-index: 100000; display: block; min-height: 0; padding: 0; background: #fbf4e8; color: #6d6051; font: 600 17px/1.5 system-ui, -apple-system, "PingFang HK", sans-serif; text-align: center; }
.buio-boot::before, #app > .boot-splash::before { content: ""; position: absolute; top: 50%; left: 50%; width: 120px; height: 120px; margin: -80px 0 0 -60px; background: url(${MARK}) center / contain no-repeat; opacity: 0; animation: buio-boot-reveal .25s ease .45s forwards; }
.buio-boot::after, .boot-splash > .boot-splash__spinner { content: ""; box-sizing: border-box; position: absolute; top: calc(50% + 60px); left: 50%; width: 28px; height: 28px; margin: 0 0 0 -14px; border: 3px solid #dff0ec; border-top-color: #0b7276; border-radius: 50%; opacity: 0; animation: buio-boot-turn .85s linear infinite, buio-boot-reveal .25s ease .45s forwards; }
.buio-boot:has(button:not([hidden]))::after { display: none; }
.buio-boot:has(button:not([hidden]))::before, .buio-boot:has(button:not([hidden])) > p { opacity: 1; animation: none; }
.buio-boot.buio-boot > p, .boot-splash > .boot-splash__label { position: absolute; top: calc(50% + 100px); right: 24px; left: 24px; margin: 0; font-size: 16px; opacity: 0; animation: buio-boot-reveal .25s ease .45s forwards; }
.buio-boot.buio-boot > button { position: absolute; top: calc(50% + 148px); left: 50%; transform: translateX(-50%); min-width: 200px; min-height: 50px; border: 0; border-radius: 15px; background: #0b7276; font-size: 17px; font-weight: 750; }
.buio-boot:has(button:not([hidden])) > p { top: calc(50% + 68px); }
@media (max-height: 480px) { .buio-boot::before, #app > .boot-splash::before { top: 34%; width: 96px; height: 96px; margin: -48px 0 0 -48px; } }
@keyframes buio-boot-turn { to { transform: rotate(360deg); } }
@keyframes buio-boot-reveal { from { opacity: 0; } to { opacity: 1; } }</style>`;

// Fetched by app-ui.js on the pages that open the chooser of classes; audience.js asks for its styles by the same number.
const CHOOSER = `/shared/app-ui/modules/audience.js?v=${files.get('modules/audience.js')}${files.get('modules/audience.css')}`;

function tags(section) {
  const sheet = name => files.has(name) ? `<link rel="stylesheet" href="/shared/app-ui/${name}?v=${files.get(name)}">` : '';
  const script = (name, more = '') => files.has(name) ? `<script src="/shared/app-ui/${name}?v=${files.get(name)}"${more}></script>` : '';
  const pad = PAD.has(section);
  return (STILL.has(section) ? '' : pad ? SLIDE_PAD : SLIDE) + sheet('app-ui.css') + sheet(`modules/${section}.css`) + (pad ? sheet('pad.css') : '') + script('app-ui.js', ` data-section="${section}" data-audience="${CHOOSER}"${pad ? ' data-pad' : ''}`) + (pad ? script('pad.js', ` data-left-out="${APP_EXCLUDED_MODULES.join(' ')}"`) : '') + script(`modules/${section}.js`, section === 'home' ? ` data-left-out="${APP_EXCLUDED_MODULES.join(' ')}"` : '');
}

/** Last in the head, so its rules follow the page's own. */
function withLayout(html, section = 'home', english = false) {
  if (/<pre>Cannot GET /.test(html)) return notice(english ? 'This page could not be found.' : '找不到這個頁面。', section, english);
  const at = html.search(/<\/head\s*>/i);
  if (at >= 0) return html.slice(0, at).replace(/<html\b/i, tag => APP_EXCLUDED_FEATURES.length ? `${tag} data-app-without="${APP_EXCLUDED_FEATURES.join(' ')}"` : tag) + (/class="(?:buio-boot|boot-splash)"/.test(html) ? BOOT : '') + tags(section) + html.slice(at);
  return /<(?:!doctype|html|body)\b/i.test(html) || html.length > 2000 ? html : notice(html, section, english);
}

/** A few words sent without a page around them ("teachers only") get one with a way back. */
function notice(words, section, english) {
  const name = english ? 'Bui O Learning' : '杯澳學習平台';
  return `<!doctype html><html lang="${english ? 'en' : 'zh-HK'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>${name}</title><link rel="stylesheet" href="/shared/theme.css"><style>body{margin:0;background:#fbf4e8;font-family:system-ui,-apple-system,"PingFang HK","Noto Sans TC","Microsoft JhengHei",sans-serif}main a{color:#0b7276;font-weight:700}</style>${tags(section)}</head><body>`
    + `<div id="app"><header class="bui-bar"><a class="bui-back" href="/">${english ? 'Home' : '返回首頁'}</a><strong class="bui-title">${name}</strong></header>`
    + `<main class="app-notice"><span><i class="app-icon" data-app-icon="info" aria-hidden="true"></i></span><p>${words}</p><a class="app-button" href="/">${english ? 'Back to home' : '返回首頁'}</a></main></div></body></html>`;
}

function layout(req, res, next) {
  if (req.method !== 'GET' || !isApp(req) || /^\/(?:api|shared|src)\//.test(req.path) || !req.headers.accept?.includes('text/html')) return next();
  // A page kept by the phone from an earlier release would name an older layout.
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];
  delete req.headers.range;
  // Taken now: a module mounted with app.use('/name', …) sees its own path without the name.
  const section = sectionOf(req.path);
  const { write, end, writeHead } = res;
  let chunks = null, decided = false;
  const collect = () => {
    if (!decided) {
      decided = true;
      if (/^text\/html/i.test(String(res.getHeader('Content-Type') || '')) && !res.getHeader('Content-Encoding') && !res.headersSent) chunks = [];
    }
    return chunks;
  };
  const bytes = (chunk, encoding) => Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8');
  // Headers wait for the finished page, whose length has changed.
  let head = null;
  res.writeHead = function (...args) {
    if (args[1] && typeof args.at(-1) === 'object') for (const [key, value] of Object.entries(args.at(-1))) res.setHeader(key, value);
    if (collect()) { head = args[0]; return res; }
    return writeHead.apply(res, args);
  };
  res.write = function (chunk, encoding, done) {
    if (!collect()) return write.call(res, chunk, encoding, done);
    chunks.push(bytes(chunk, encoding));
    const callback = typeof encoding === 'function' ? encoding : done;
    if (callback) process.nextTick(callback);
    return true;
  };
  res.end = function (chunk, encoding, done) {
    if (typeof chunk === 'function') { done = chunk; chunk = undefined; }
    if (!collect()) return end.call(res, chunk, encoding, done);
    if (chunk) chunks.push(bytes(chunk, encoding));
    // Express forbids every style on its own error page, which notice() replaces.
    if (res.getHeader('Content-Security-Policy') === "default-src 'none'") res.removeHeader('Content-Security-Policy');
    const page = Buffer.from(withLayout(Buffer.concat(chunks).toString('utf8'), section, /(?:^|;\s*)buiLang=en/.test(req.headers.cookie || '')));
    chunks = null;
    Object.assign(res, { write, end, writeHead });
    if (head) res.statusCode = head;
    res.removeHeader('ETag');
    res.removeHeader('Last-Modified');
    res.removeHeader('Accept-Ranges');
    res.set({ 'Content-Length': String(page.length), 'Cache-Control': 'private, no-store' });
    res.vary('User-Agent');
    return res.end(page, typeof encoding === 'function' ? encoding : done);
  };
  next();
}

module.exports = { APP_EXCLUDED_FEATURES, APP_EXCLUDED_MODULES, isApp, leftOutOfApp, layout, sectionOf, withLayout };
