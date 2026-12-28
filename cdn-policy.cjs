'use strict';
const path = require('node:path');
const onHeaders = require('on-headers');
const { assetStatic: serve } = require('./shared/asset-static');

const header = 'Cloudflare-CDN-Cache-Control';
const sharedClient = /^(art\/|i18n\/|[^/]+\.css$|(?:i18n|loading|math-grading|classroom-audience(?:-dialog|-editor)?|game-frame|game-question-penalty|reliable-request|site-move|socket-health)\.m?js$)/;
const media = /\.(glb|bin|wasm|webp|avif|png|jpe?g|gif|svg|ico|mp3|ogg|wav|webm|mp4|woff2?|ttf|otf)$/i;
function lifetime(url) {
  if (/^\/boot-recovery\//.test(url) || /\.test\.|\/package\.json$/i.test(url)) return 0;
  if (url.startsWith('/shared/') && !sharedClient.test(url.slice(8))) return 0;
  if (!media.test(url) && !/\.(m?js|css|json)$/i.test(url)) return 0;
  if (/^\/(pet|science-lab|pokemon-rpg|portal-assets)\/assets\/[^/]+$/.test(url)
      && /-(?:[\w-]{8}|[a-f0-9]{10,})\.\w+$/.test(path.basename(url))) return 31536000;
  if (/^\/(vendor\/|(?:game|tower-defense)\/vendor\/phaser\/)/.test(url)) return 2592000;
  return media.test(url) ? 3600 : 60;
}

// Install before session middleware so we see final cookies, status and privacy
// directives. Only successful file handlers below opt into a shared lifetime.
function edgePolicy(req, res, next) {
  onHeaders(res, () => {
    const ttl = res.locals.edgeSeconds;
    const safe = ttl && ['GET','HEAD'].includes(req.method) && [200,206,304].includes(res.statusCode)
      && !res.hasHeader(header) && !res.hasHeader('Set-Cookie')
      && !/\b(private|no-store)\b/i.test(res.getHeader('Cache-Control') || '');
    res.setHeader(header, safe ? 'public, max-age=' + ttl : 'no-store');
  });
  next();
}
function publicFile(res) {
  res.locals.edgeSeconds = lifetime(res.req.originalUrl.split('?')[0]);
}
function assetStatic(root, options = {}) {
  return serve(root, { ...options, setHeaders(res, file, stat) {
    options.setHeaders?.(res, file, stat);
    publicFile(res);
  } });
}
module.exports = { edgePolicy, assetStatic, publicFile, sharedClient, lifetime };
