// Read-only diagnostics, no sign-in or Apple credentials. Run from mobile-app.
import { readFile } from 'node:fs/promises';
import { publicPages } from './release-parts.mjs';
const json = async file => JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
const { backendUrl, backupUrl, reviewUrl } = await json('../mobile.config.json');
const faults = [];
try {
  const school = await json('../../legal/school.json');
  for (const [name,value] of Object.entries(school))
    if (!value?.trim()) faults.push('legal/school.json — ' + name);
} catch (error) {
  faults.push('School details unavailable in this checkout — ' + error.code);
}
async function check(address, api = false) {
  try {
    const r = await fetch(address, { redirect:'manual', signal:AbortSignal.timeout(12000) });
    const type = r.headers.get('content-type') || '';
    const good = api
      ? r.status === 401 && type.includes('application/json') && (await r.json()).success === false
      : r.status === 200 && type.includes('text/html') && /<html[\s>]/i.test(await r.text());
    if (!good) faults.push(address + ' — HTTP ' + r.status + (api ? ' (expected unauthenticated JSON 401)' : ' (expected HTML 200)'));
    else console.log('OK', address, r.status);
  } catch (error) { faults.push(address + ' — ' + (error.cause?.code || error.message)); }
}
const jobs = [publicPages(backendUrl).then(messages => faults.push(...messages))];
for (const origin of new Set([backendUrl,backupUrl,reviewUrl].filter(Boolean))) {
  jobs.push(check(origin + '/'), check(origin + '/api/offline-practice',true));
}
await Promise.all(jobs);
for (const issue of faults.sort()) console.error('CHECK',issue);
console.log('Unresolved:',faults.length,'— reachability only. Review login and device testing are separate.');
process.exitCode = faults.length ? 1 : 0;
