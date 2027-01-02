import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { configuration, validateBackend } from '../scripts/config.mjs';

test('the app stays on the HTTPS addresses of the platform and does not enable HTTP interception', async () => {
  const { capacitor } = await configuration();
  assert.equal(capacitor.appId, 'com.buioplatform.learning');
  assert.equal(capacitor.server.url, 'https://app.buioplatform.com');
  // The website changes over to app2 by itself when a connection stalls.
  assert.deepEqual(capacitor.server.allowNavigation, ['app.buioplatform.com', 'app2.buioplatform.com', 'buio-review.onrender.com']);
  const fixture = await configuration({ backendUrl: 'http://127.0.0.1:3000', development: true });
  assert.deepEqual(fixture.capacitor.server.allowNavigation, ['127.0.0.1:3000']);
  assert.equal(capacitor.server.cleartext, false);
  assert.equal(capacitor.android.allowMixedContent, false);
  assert.equal(capacitor.ios.webContentsDebuggingEnabled, false);
  assert.equal(capacitor.ios.contentInset, 'never');
  assert.equal(capacitor.plugins?.CapacitorHttp, undefined);
  assert.deepEqual(capacitor.includePlugins, ['@capacitor/app']);
});

test('unsafe backend URLs are rejected and development HTTP is loopback-only', () => {
  for (const url of ['http://example.com', 'javascript:alert(1)', 'file:///etc/passwd',
    'https://name:password@example.com', 'https://example.com/path',
    'https://example.com?token=secret', 'https://example.com/#fragment']) {
    assert.throws(() => validateBackend(url), /HTTPS|origin/);
  }
  assert.throws(() => validateBackend('http://127.0.0.1:3000'));
  assert.equal(validateBackend('http://127.0.0.1:3000', { development: true }), 'http://127.0.0.1:3000');
  assert.throws(() => validateBackend('http://example.com', { development: true }));
});

test('all current hub modules remain accounted for, including teacher flows', async t => {
  const modules = JSON.parse(await readFile(new URL('../modules.json', import.meta.url)));
  const ids = new Set(modules.map(module => module.id));
  assert.equal(ids.size, 19);
  assert.ok(!ids.has('pokemon-rpg'), 'Left out of the app: it uses characters owned by others');
  for (const module of modules) {
    assert.match(module.path, /^\/[a-z-]+(?:\.html)?$/);
    assert.ok(module.roles.length);
  }
  let source;
  try { source = await readFile(new URL('../../src/config.js', import.meta.url), 'utf8'); }
  catch { t.diagnostic('Hub-source coverage check is available in the full BuiO repository.'); return; }
  for (const [, id] of source.matchAll(/id:\s*'([^']+)'/g)) if (id !== 'pokemon-rpg') assert.ok(ids.has(id), `Missing hub module: ${id}`);
});

test('iOS permissions, persistent website data and native runtime are wired into the actual storyboard', async () => {
  const plist = await readFile(new URL('../ios/App/App/Info.plist', import.meta.url), 'utf8');
  for (const key of ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSPhotoLibraryUsageDescription']) assert.ok(plist.includes(key));
  assert.ok(!plist.includes('NSAllowsArbitraryLoads'));
  const storyboard = await readFile(new URL('../ios/App/App/Base.lproj/Main.storyboard', import.meta.url), 'utf8');
  assert.ok(storyboard.includes('customClass="BuiOViewController" customModule="App"'));
  const scene = await readFile(new URL('../ios/App/App/SceneDelegate.swift', import.meta.url), 'utf8');
  assert.ok(scene.includes('window?.rootViewController = BuiOViewController()'));
  const swift = await readFile(new URL('../ios/App/App/AppDelegate.swift', import.meta.url), 'utf8');
  assert.ok(swift.includes('configuration.websiteDataStore = .default()'));
  assert.ok(swift.includes('injectionTime: .atDocumentStart'));
  assert.ok(swift.includes('override func capacitorDidLoad()'));
  assert.ok(swift.includes('webView.configuration.userContentController.addUserScript'));
});

test('the pages inside the app hold no account data and say that the modules need a connection', async () => {
  const manifest = JSON.parse(await readFile(new URL('../www/app-manifest.json', import.meta.url)));
  assert.equal(manifest.mode, 'online');
  assert.equal(manifest.modules.length, 19);
  assert.match(await readFile(new URL('../www/offline.html', import.meta.url), 'utf8'), /暫時未能連接[\s\S]*Wi-Fi/);
  for (const file of manifest.bundledAssets) {
    await access(new URL('../www/' + file, import.meta.url));
    const source = await readFile(new URL('../www/' + file, import.meta.url), 'utf8');
    assert.ok(!/__BUIO|BUIO_MOBILE_CSS|BUIO_PRESENTATION/.test(source), file + ' is complete');
    assert.ok(!/SUPABASE_SERVICE_ROLE_KEY|SESSION_SECRET|passwordhash/.test(source));
  }
});

