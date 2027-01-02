import policy from '../cdn-policy.cjs';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';

// Enumerate deployed URLs, not raw art, precompression sidecars or QA files.
const files = [];
const root = path.resolve(import.meta.dirname, '..');
function add(prefix, dir, pattern = /./) {
  const base = path.join(root, dir);
  for (const item of fs.readdirSync(base, { recursive: true, withFileTypes: true })) {
    if (item.isDirectory()) continue;
    const file = path.join(item.parentPath, item.name);
    let name = path.relative(base, file).split(path.sep).join('/');
    if (name.endsWith('package.json') || !pattern.test(name) || /(^|\/)\.|\.(?:map|br|gz|html|md|txt|ts|cjs)$|\.test\./i.test(name)) continue;
    if (prefix === 'pet/assets') {
      if (!/-[\w-]{8,}\.(js|css|webp|wasm|glb)$|^seabed-[a-f0-9]{16}\.bin$/i.test(name)) continue;
      if (name.startsWith('compact-v1/')) name = name.slice(11) + '?quality=compact-v1';
    }
    files.push({ url: '/' + prefix + '/' + name, group: prefix, ext: path.extname(file), size: fs.statSync(file).size });
  }
}
for (const [url, app, folders] of [
  ['math-app','math','css js images'], ['multiplication-checklist','multiplication'],
  ['chinese'], ['english','english','js'], ['phonics','phonics','css js words'], ['online-homework'], ['ai-chat'],
  ['class-games'], ['game','game','css js images'], ['games','game-hub'], ['quiz-mode','quiz','css js assets'],
  ['tower-defense','tower-defense','css js assets'], ['arcade','arcade','shell games'], ['homework'],
]) for (const folder of (folders || 'css js').split(' ')) add(url+'/'+folder, (app || url)+'-app/public/'+folder);
add('buzzer/assets','buzzer-app/public');
add('src','src');
add('shared','shared',policy.sharedClient);
for (const app of ['pet','science-lab','pokemon-rpg']) add(app+'/assets',app+'-app/dist/assets');
add('science-lab/media','science-lab-app/public/media');
add('portal-assets/assets','tmp/portal-dist/assets');
add('vendor','node_modules/exceljs/dist',/^exceljs(\.min)?\.js$/);
add('vendor/jszip/3.10.1','node_modules/jszip/dist');
add('vendor/chart.js/4.4.7','node_modules/chart.js/dist',/^chart.*\.js$/);
for (const url of ['vendor/phaser/4.2.1','game/vendor/phaser','tower-defense/vendor/phaser']) add(url,'node_modules/phaser/dist',/\.js$/);
files.push({url:'/homework/art/reward-rabbit.webp',group:'homework/art',ext:'.webp',size:0});
const groups = Object.groupBy(files, f => f.group.split('/')[0]);
for (const [group, items] of Object.entries(groups)) console.log(group, items.length,
  Object.keys(Object.groupBy(items, f => f.ext)).join(' '));
console.log('total',files.length);


const live = process.argv.includes('--live');
const local = process.argv.includes('--local');
if (live && local) throw Error('Choose one audit target');
if (live || local) {
  const fixture = local && await (await import('./lib-online-homework-live.mjs')).start('cdn-audit', {
    extraEnv: { HIDDEN_MODULES:'' }
  });
  try {
    const origin = live ? 'https://app.buioplatform.com' : fixture.base;
    const samples = Object.values(Object.groupBy(files, f => f.group + ':' + f.ext + (f.url.includes('?') ? ':compact' : '')))
      .map(list => list.sort((a,b) => a.size-b.size)[0]);
    if (live) {
      // The portal stylesheet hash includes checkout line endings. Use the
      // published entry points when checking a Linux build from Windows.
      const home = await fetch(origin + '/', {redirect:'error', signal:AbortSignal.timeout(15000)});
      const html = await home.text();
      for (const asset of samples.filter(f => f.group === 'portal-assets/assets')) {
        const entries = html.match(/\/portal-assets\/assets\/[\w.-]+/g) || [];
        const url = entries.find(entry => entry.endsWith(asset.ext));
        if (!url) throw Error('Missing portal entry ' + asset.ext);
        asset.url = url;
      }
    }
    const pending = local ? [...files] : [...samples];
    const totals = {};
    let failures = 0;
    async function worker() {
      while (pending.length) {
        const {url,group} = pending.shift();
        const counters = totals[group.split('/')[0]] ??= { checked:0, passed:0 };
        counters.checked++;
        const read = () => fetch(origin + url, {method:'HEAD', redirect:'manual', signal:AbortSignal.timeout(15000)});
        try {
          const first = await read();
          const last = live && first.ok ? await read() : first;
          const header = live ? 'cf-cache-status' : 'cloudflare-cdn-cache-control';
          const state = last.headers.get(header);
          if (live) console.log(url, first.status, first.headers.get(header), state);
          if (last.status !== 200 || last.headers.has('set-cookie') ||
              !(live ? state === 'HIT' : /^public, max-age=\d+$/.test(state))) {
            failures++;
            if (local && failures <= 15) console.error(url, last.status, state);
          } else counters.passed++;
          if (live) await pause(180);
        } catch (e) { failures++; console.error(url,e.message); }
      }
    }
    await Promise.all(Array.from({length:live ? 2 : 8},worker));
    console.table(totals);
    console.log('checked',live ? samples.length : files.length,'failed',failures);
    for (const url of ['/api/health','/api/ai-chat/home','/whiteboard/','/science-inquiry/','/report-app/js/report.js','/pet','/science-lab/media/index.json']) {
      const reply = await fetch(origin + url, {method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(15000)});
      const state = reply.headers.get(live ? 'cf-cache-status' : 'cloudflare-cdn-cache-control');
      console.log(url, reply.status, state);
      if (reply.status >= 500 || !(live ? ['DYNAMIC','BYPASS'].includes(state) : state === 'no-store')) failures++;
    }
    if (failures) process.exitCode = 1;
  } finally { if (fixture) await fixture.finish(); }
}
