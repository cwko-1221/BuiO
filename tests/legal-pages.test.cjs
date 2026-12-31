const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { page, render, BLANKS } = require('../legal/pages.cjs');
const school = Object.fromEntries(Object.keys(BLANKS).map(key => [key, `<${key}>`]));

test('both pages exist in both languages, mark what the school must fill in and escape what it wrote', () => {
  for (const name of ['privacy', 'support']) for (const english of [false, true]) {
    const empty = render(name, english, {}), filled = render(name, english, school);
    assert.match(empty, english ? /To fill in/ : /待填/);
    assert.doesNotMatch(filled, /class="blank"|\{\{|<email>/);
    assert.match(filled, /<a href="mailto:[^"]*">&lt;email&gt;<\/a>/);
    assert.equal(filled.match(/<h1[ >]/g).length, 1);
  }
  for (const company of ['Render', 'Supabase', 'Cloudflare', 'Microsoft Azure', 'OpenRouter', 'Google', 'Exa']) for (const english of [false, true]) assert.ok(render('privacy', english, school).includes(company), company);
});

test('they open without signing in and follow the reader\'s language', async t => {
  const app = express();
  for (const name of ['privacy', 'support']) app.get('/' + name, page(name));
  const server = app.listen(0, '127.0.0.1'); t.after(() => server.close());
  await new Promise(done => server.once('listening', done));
  const get = async (path, headers = {}) => { const answer = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers }); assert.equal(answer.status, 200); return answer.text(); };
  assert.match(await get('/privacy', { 'accept-language': 'zh-HK,zh;q=0.9' }), /lang="zh-HK"/);
  assert.match(await get('/privacy', { 'accept-language': 'en-GB' }), /lang="en"/);
  assert.match(await get('/support?lang=en', { cookie: 'buiLang=zh' }), /lang="en"/);
  assert.match(await get('/support', { cookie: 'buiLang=en-US', 'accept-language': 'zh-HK' }), /lang="en"/);
});
