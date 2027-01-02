// Read-only diagnostics, no sign-in or Apple credentials. Run from mobile-app.
import { readFile } from 'node:fs/promises';
import { isCloudflareChallenge, publicPages } from './release-parts.mjs';
const json = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
const { backendUrl, backupUrl, reviewUrl } = await json('../mobile.config.json');
const faults = [];
const primaryChallenges = [];
let backupFaultCount = 0;
try {
  const school = await json('../../legal/school.json');
  for (const [name,value] of Object.entries(school))
    if (!value?.trim()) faults.push('legal/school.json — ' + name);
} catch (error) {
  faults.push('School details unavailable in this checkout — ' + error.code);
}
async function check(origin, path, api = false) {
  const address = origin + path;
  try {
    const r = await fetch(address, { headers:{Origin:new URL(address).origin}, redirect:'manual', signal:AbortSignal.timeout(12000) });
    const type = r.headers.get('content-type') || '';
    if (isCloudflareChallenge(r)) {
      const html = await r.text();
      const code = html.match(/error(?: code)?[: ]+(1[0-9]{3})\b/i)?.[1] || 'unknown';
      if (!api) console.log('Service 403 diagnostics', { edge: true, challenge: true, block: false, code });
      const msg = address + ' — HTTP 403 Cloudflare runner challenge';
      if (origin === backendUrl && backupUrl && backupUrl !== backendUrl) {
        primaryChallenges.push(msg);
      } else {
        if (origin === backupUrl) backupFaultCount++;
        faults.push(msg);
      }
      return;
    }
    if (r.status === 403 && !api) {
      // Do not log response bodies, IP addresses, cookies or request identifiers.
      const html = await r.text();
      const edge = r.headers.has('cf-ray');
      const challenge = r.headers.get('cf-mitigated') === 'challenge';
      const block = /you have been blocked|attention required|cloudflare ray id/i.test(html);
      const code = html.match(/error(?: code)?[: ]+(1[0-9]{3})\b/i)?.[1] || 'unknown';
      console.log('Service 403 diagnostics', {edge, challenge, block, code});
    }
    const good = api
      ? r.status === 401 && type.includes('application/json') && (await r.json()).success === false
      : r.status === 200 && type.includes('text/html') && /<html[\s>]/i.test(await r.text());
    if (!good) {
      if (origin === backupUrl) backupFaultCount++;
      faults.push(address + ' — HTTP ' + r.status + (api ? ' (expected unauthenticated JSON 401)' : ' (expected HTML 200)'));
    } else console.log('OK', address, r.status);
  } catch (error) {
    if (origin === backupUrl) backupFaultCount++;
    faults.push(address + ' — ' + (error.cause?.code || error.message));
  }
}
const jobs = [publicPages(backendUrl, fetch, { fallbackOrigin: backupUrl }).then(messages => faults.push(...messages))];
if (backupUrl && backupUrl !== backendUrl) jobs.push(publicPages(backupUrl).then(messages => {
  console.log('Backup privacy and support pages, unresolved:', messages.length);
  backupFaultCount += messages.length;
  faults.push(...messages);
}));
for (const origin of new Set([backendUrl,backupUrl,reviewUrl].filter(Boolean))) {
  jobs.push((async () => {
    if (origin === reviewUrl) {
      // Match the iOS demo launch budget without relaxing the warm-page limits.
      const started = Date.now();
      let ready = false, reason = 'not ready';
      while (Date.now() - started < 95000) {
        const remaining = Math.max(1, 95000 - (Date.now() - started));
        try {
          const r = await fetch(origin + '/health/live', { redirect:'manual', signal:AbortSignal.timeout(Math.min(10000,remaining)) });
          if (r.status === 200 && (await r.json()).status === 'ok') { ready = true; break; }
          reason = 'HTTP ' + r.status;
        } catch (error) { reason = error.cause?.code || error.message; }
        await new Promise(resolve => setTimeout(resolve, Math.min(3000, Math.max(0,95000 - (Date.now() - started)))));
      }
      console.log('Demo readiness (ms)',Date.now() - started);
      if (!ready) { faults.push(origin + ' not ready within 95 seconds: ' + reason); return; }
    }
    await Promise.all([check(origin, '/'), check(origin, '/api/offline-practice', true)]);
  })());
}
await Promise.all(jobs);
if (primaryChallenges.length) {
  if (backupFaultCount === 0) {
    console.log('NOTE Primary origin returned Cloudflare runner challenge (' + primaryChallenges.length + ' endpoints); paired backup origin passed all checks.');
  } else {
    faults.push(...primaryChallenges);
  }
}
for (const issue of faults.sort()) console.error('CHECK',issue);
console.log('Unresolved:',faults.length,'— reachability only. Review login and device testing are separate.');
process.exitCode = faults.length ? 1 : 0;
