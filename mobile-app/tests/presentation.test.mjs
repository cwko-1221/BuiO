import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const buioPresentation = new Function(await readFile(new URL('../web/presentation.js', import.meta.url), 'utf8') + ';return buioPresentation;')();
const plain = { landscape: false, immersive: false, lightStatus: false, background: '#fffdf8', awake: false, swipeBack: true };

test('a page that asks for nothing is upright, with bars and dark text on cream', () => {
  assert.deepEqual(buioPresentation(), plain);
  assert.deepEqual(buioPresentation({ play: null, dark: null, bar: '' }), plain);
  for (const play of ['', 'portrait', 'LANDSCAPE', 'true']) assert.deepEqual(buioPresentation({ play }), plain, 'an unknown word changes nothing');
});
test('only "landscape" turns the phone; "any" takes the screen without turning', () => {
  assert.deepEqual(buioPresentation({ play: 'landscape' }), { landscape: true, immersive: true, lightStatus: false, background: '#101820', awake: true, swipeBack: false });
  assert.deepEqual(buioPresentation({ play: 'any' }), { landscape: false, immersive: true, lightStatus: false, background: '#101820', awake: true, swipeBack: false });
});
test('data-app-stay switches the swipe back off and changes nothing else', async () => {
  for (const stay of ['', 'true', 'lesson']) assert.deepEqual(buioPresentation({ stay }), { ...plain, swipeBack: false });
  assert.deepEqual(buioPresentation({ stay: null }), plain);
  assert.deepEqual(buioPresentation({ stay: '', dark: '#2a2142' }), { ...buioPresentation({ dark: '#2a2142' }), swipeBack: false });
  const swift = await readFile(new URL('../ios/App/App/AppDelegate.swift', import.meta.url), 'utf8');
  assert.ok(swift.includes('allowsBackForwardNavigationGestures = !immersive && body["swipeBack"] as? Bool != false'));
  for (const start of ['fileprivate func pageStarted() {', 'private func showOffline(']) assert.match(swift.slice(swift.indexOf(start)).slice(0, 500), /allowsBackForwardNavigationGestures = true/, start + ' gives it back');
});
test('dark pages get light text and their own colour, and only real colours pass', () => {
  assert.deepEqual(buioPresentation({ dark: '#2A2142' }), { ...plain, lightStatus: true, background: '#2a2142' });
  assert.deepEqual(buioPresentation({ dark: '' }), { ...plain, lightStatus: true, background: '#101820' });
  assert.equal(buioPresentation({ bar: ' #fbf4e8 ' }).background, '#fbf4e8');
  assert.equal(buioPresentation({ bar: 'url(https://example.com)' }).background, '#fffdf8');
  assert.equal(buioPresentation({ awake: true }).awake, true);
});
test('the app takes rotation from the page alone, on both systems', async () => {
  for (const file of ['ios/App/App/AppDelegate.swift', 'android/app/src/main/java/com/buioplatform/learning/MainActivity.java']) {
    const source = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /"\/(?:pet|game|tower-defense|arcade|science-lab)/, file + ' names no module');
    for (const word of ['landscape', 'immersive', 'lightStatus', 'background', 'awake']) assert.ok(source.includes('"' + word + '"'), file + ' reads ' + word);
  }
  const runtime = await readFile(new URL('../web/runtime.js', import.meta.url), 'utf8');
  assert.match(runtime, /attributeFilter: \['data-app-play', 'data-app-dark', 'data-app-stay'\]/);
});
test('messages count only from the platform\'s own two addresses and the main page', async () => {
  const swift = await readFile(new URL('../ios/App/App/AppDelegate.swift', import.meta.url), 'utf8'), native = await readFile(new URL('../ios/App/App/BuiONative.swift', import.meta.url), 'utf8');
  assert.match(swift, /guard message\.frameInfo\.isMainFrame,[\s\S]{0,160}isPlatform\(url\)/);
  assert.match(native, /guard message\.frameInfo\.isMainFrame, let owner = owner, local \|\| owner\.isPlatform\(message\.frameInfo\.securityOrigin\)/);
  const java = await readFile(new URL('../android/app/src/main/java/com/buioplatform/learning/MainActivity.java', import.meta.url), 'utf8');
  assert.equal(java.match(/addWebMessageListener\(webView, "\w+", origins,/g).length, 2);
  assert.equal(java.match(/mainFrame \? parse/g).length, 2);
  assert.doesNotMatch(java, /"\*"/);
});
