'use strict';
const { parentPort } = require('node:worker_threads');
const legacy = require('bcryptjs');
let native;
try { native = require('bcrypt'); }
catch { /* Keep existing accounts usable if the native binding is unavailable. */ }

const nativeHash = /^\$2[ab]\$\d{2}\$[./A-Za-z0-9]{53}$/;
function implementation(operation, password, value) {
  // bcryptjs encodes unpaired UTF-16 surrogates differently. Keep the
  // existing verifier for those strings and bcrypt variants the binding lacks.
  if (!native || typeof password !== 'string' || /[\uD800-\uDFFF]/u.test(password)) return legacy;
  if (operation === 'compare') return typeof value === 'string' && nativeHash.test(value) ? native : legacy;
  return Number.isInteger(value) && value >= 4 && value <= 31 ? native : legacy;
}

parentPort.on('message', ({ id, operation, password, value }) => {
  try {
    const bcrypt = implementation(operation, password, value);
    const result = operation === 'compare' ? bcrypt.compareSync(password, value) : bcrypt.hashSync(password, value);
    parentPort.postMessage({ id, result });
  } catch { parentPort.postMessage({ id, failed: true }); }
});
