'use strict';

// app.<domain> goes through the CDN and app2.<domain> goes straight to the
// server. They are one site on two separate network paths: a login made on one
// must work on the other, and a page on one may call the other when its own
// connection is stuck. Every other hostname keeps its single-host behaviour.
function createSiteRoute(domain) {
  const hosts = domain ? new Set(['app.' + domain, 'app2.' + domain]) : new Set();
  const paired = req => hosts.has(String(req.headers.host || '').toLowerCase().replace(/:\d+$/, ''));
  return {
    paired,
    origins: req => [...hosts].map(host => req.protocol + '://' + host + (/:\d+$/.exec(req.headers.host || '')?.[0] || '')),
    cookieDomain: req => paired(req) ? domain : undefined,
    // Extra connect-src entries for pages that set their own security policy.
    connectSources: req => {
      if (!paired(req)) return '';
      const port = /:\d+$/.exec(req.headers.host)?.[0] || '';
      return [...hosts].map(host => ` ${req.protocol}://${host}${port}`).join('');
    },
  };
}

module.exports = { createSiteRoute };
