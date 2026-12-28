'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { edgePolicy, assetStatic, publicFile, lifetime } = require('../cdn-policy.cjs');
const { once } = require('node:events');
const path = require('node:path');

test('edge lifetime distinguishes build hashes, replaceable assets and recovery', () => {
  assert.equal(lifetime('/pet/assets/model-CjkoNgqz.glb'),31536000);
  assert.equal(lifetime('/game/images/sky-panorama.webp'),3600);
  assert.equal(lifetime('/arcade/games/dive/sites/reef.json'),60);
  assert.equal(lifetime('/homework/js/report-period.mjs'),60);
  for (const url of ['/boot-recovery/100/src/main.js','/shared/passwords.cjs','/shared/admin-auth.js',
    '/src/main.js.map','/buzzer/assets/index.html','/game/js/v2/package.json']) assert.equal(lifetime(url),0);
});

test('only successful public files with no private headers or cookies reach Cloudflare', async t => {
  const app = express();
  app.use(edgePolicy);
  app.use('/src', assetStatic(path.resolve(__dirname,'../src'),{
    setHeaders: res => res.set('Cache-Control','public, no-cache')
  }));
  app.get('/redirect.js', (_,res) => { publicFile(res); res.redirect('/'); });
  app.get('/secret.js', (_,res) => { publicFile(res); res.set('Cache-Control','private').send('private'); });
  app.get('/cookie.js', (_,res) => { publicFile(res); res.cookie('example','1').send('cookie'); });
  app.get('/api/photo.webp', (_,res) => res.send('user'));
  const server = app.listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const read = (url,headers) => fetch('http://127.0.0.1:'+server.address().port+url,{headers,redirect:'manual'});
  const edge = r => r.headers.get('cloudflare-cdn-cache-control');
  const script = await read('/src/main.js?v=2');
  assert.equal(edge(script),'public, max-age=60');
  assert.equal(script.headers.get('cache-control'),'public, no-cache');
  const identity = await read('/src/main.js',{'accept-encoding':'identity'});
  assert.equal(await identity.text(),await script.text());
  assert.equal(edge(identity),edge(script));
  const range = await read('/src/main.js',{range:'bytes=0-15'});
  assert.equal(range.status,206);
  assert.equal(edge(range),edge(script));
  for (const url of ['/src/missing.js','/redirect.js','/secret.js','/cookie.js','/api/photo.webp'])
    assert.equal(edge(await read(url)),'no-store',url);
});
