'use strict';

const { createHash, randomBytes } = require('node:crypto');

// Moves people from a retired hostname to app.<domain>. Browsers never share a
// login or stored data between two sites, so the old page hands both to the
// server for a moment and receives a ticket that the new site exchanges once.
const LIFETIME = 60_000, MAX_DATA = 1024 * 1024, MAX_TOTAL = 48 * 1024 * 1024;
const tickets = new Map();
let held = 0;
const digest = ticket => createHash('sha256').update(String(ticket)).digest('hex');
function drop(key) { const entry = tickets.get(key); if (entry) { held -= entry.bytes; tickets.delete(key); } }
function sweep(now) {
  for (const [key, entry] of tickets) if (entry.expires <= now) drop(key); else break;
}

// Reclaim abandoned transfers even if nobody else visits the old address.
setInterval(() => sweep(Date.now()), 15000).unref();

function issue({ studentId, data, quiz, retired = false }) {
  // Keep the signed quiz server-side. Only the originating account may receive
  // progress. Count actual UTF-8 bytes, including the quiz and ticket overhead.
  sweep(Date.now());
  const body = Buffer.from(JSON.stringify({
    data: studentId && data && typeof data === 'object' ? data : null,
    quiz: studentId && retired ? quiz : undefined,
  }));
  if (body.length > MAX_DATA) throw Object.assign(Error('Handoff part too large'), { status: 413 });
  const bytes = body.length + 512;
  if (held + bytes > MAX_TOTAL || tickets.size >= 4096) {
    throw Object.assign(Error('Handoff capacity busy'), { status: 503 });
  }
  const entry = { studentId: studentId || null, body, bytes, retired, expires: Date.now() + LIFETIME };
  const ticket = randomBytes(32).toString('base64url');
  tickets.set(digest(ticket), entry); held += entry.bytes;
  return ticket;
}
// A ticket works once, whether or not the exchange then succeeds.
function redeem(ticket) {
  const key = digest(ticket), entry = tickets.get(key);
  if (!entry) return null;
  drop(key);
  return entry.expires > Date.now() ? { studentId: entry.studentId, retired: entry.retired, ...JSON.parse(entry.body.toString()) } : null;
}

// Devices whose progress the new address has confirmed. Only saves a repeated
// upload: after a restart the data is sent once more and ignored on arrival.
const confirmed = new Map(), CONFIRMED_FOR = 12 * 3600_000;
const validDevice = device => typeof device === 'string' && /^[\da-f-]{36}$/i.test(device);
function confirm(studentId, device) {
  if (!studentId || !validDevice(device)) return false;
  const key = studentId + ':' + device;
  confirmed.delete(key); confirmed.set(key, Date.now() + CONFIRMED_FOR);
  if (confirmed.size > 5000) confirmed.delete(confirmed.keys().next().value);
  return true;
}
const isConfirmed = (studentId, device) => Boolean(studentId && validDevice(device) && confirmed.get(studentId + ':' + device) > Date.now());

const page = mode => `<!doctype html>
<html lang="zh-HK"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>BuiO</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:12px;padding:24px;background:#f6f8fb;color:#162033;font:16px/1.6 system-ui,sans-serif;text-align:center}p{margin:0}a{color:#09626c}</style></head>
<body><p id="message" role="status">正在前往 BuiO 新網址…<br><span lang="en">Opening the new BuiO address…</span></p>
<script data-network-only src="/shared/loading.js"></script><script src="/shared/reliable-request.js"></script><script src="/shared/site-move.js" data-mode="${mode}"></script></body></html>`;

function createSiteMove({ domain, from }) {
  const retired = new Set(domain ? from : []);
  const leaving = req => retired.has(String(req.headers.host || '').toLowerCase().replace(/:\d+$/, ''));
  const send = (res, mode) => res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }).type('html').send(page(mode));
  return {
    leaving,
    // Only a person opening a page is moved. Requests from pages already open,
    // the mobile app, and anyone the new address cannot reach stay as they are.
    middleware(req, res, next) {
      if (req.method !== 'GET') return next();
      if (req.path === '/arrive' && !leaving(req)) return send(res, 'arrive');
      if (!leaving(req)) return next();
      if (req.path === '/move') return send(res, 'move');
      const dest = req.get('Sec-Fetch-Dest');
      if ((dest ? dest !== 'document' : !req.get('Accept')?.includes('text/html'))
        || /^\/(?:api|shared|socket\.io|health|boot-recovery)(?:\/|$)/.test(req.path)
        || /BuiOApp\//.test(req.get('User-Agent') || '') || /(?:^|;\s*)buio_stay=1/.test(req.headers.cookie || '')) return next();
      res.set({ 'Cache-Control': 'no-store', Vary: 'Cookie, User-Agent' }).redirect(302, '/move?to=' + encodeURIComponent(req.originalUrl));
    },
  };
}

module.exports = { createSiteMove, issue, redeem, confirm, isConfirmed };
