import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { versions } from '../scripts/versions.mjs';

const root = new URL('../', import.meta.url), read = file => readFile(new URL(file, root), 'utf8');
const settings = JSON.parse(await read('mobile.config.json'));

/** Enough of a property list reader for our own files. */
function plist(source) {
  const tokens = [...source.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(dict|array)>|<\/(dict|array)>|<(key|string|integer)>([^<]*)<\/\3>|<(true|false|array|dict)\/>/g)];
  let at = 0;
  const value = () => {
    const token = tokens[at++];
    if (token[5]) return { true: true, false: false, array: [], dict: {} }[token[5]];
    if (token[3]) return token[3] === 'integer' ? Number(token[4]) : token[4];
    const out = token[1] === 'array' ? [] : {};
    while (!tokens[at][2]) { if (token[1] === 'array') out.push(value()); else { const key = tokens[at++][4]; assert.ok(!(key in out), 'twice: ' + key); out[key] = value(); } }
    at++; return out;
  };
  const out = value(); assert.equal(at, tokens.length); return out;
}
const strings = source => Object.fromEntries([...source.matchAll(/^"(\w+)" = "([^"]+)";$/gm)].map(match => [match[1], match[2]]));
const png = async file => { const bytes = await readFile(new URL(file, root)); return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), colour: bytes[25] }; };

test('one version everywhere', async () => {
  assert.deepEqual(await versions(root, settings, false), [], 'run npm run prepare:app');
  for (const file of ['package.json', 'package-lock.json']) assert.equal(JSON.parse(await read(file)).version, settings.version, file);
  const project = await read('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal(project.match(new RegExp('PRODUCT_BUNDLE_IDENTIFIER = ' + settings.appId.replaceAll('.', '\\.') + ';', 'g')).length, 2);
});

test('Info.plist answers what App Store Connect asks', async () => {
  const info = plist(await read('ios/App/App/Info.plist'));
  assert.equal(info.CFBundleDevelopmentRegion, 'zh-Hant');
  assert.equal(info.ITSAppUsesNonExemptEncryption, false);
  assert.deepEqual(info.UIRequiredDeviceCapabilities, ['arm64']);
  assert.equal(info.UIRequiresFullScreen, true);
  assert.deepEqual(info.CFBundleLocalizations.sort(), ['en', 'zh-Hant']);
  assert.ok(!('NSAppTransportSecurity' in info) || !info.NSAppTransportSecurity.NSAllowsArbitraryLoads);
  const chinese = strings(await read('ios/App/App/zh-Hant.lproj/InfoPlist.strings')), english = strings(await read('ios/App/App/en.lproj/InfoPlist.strings'));
  assert.deepEqual(Object.keys(chinese).sort(), Object.keys(english).sort());
  const asked = Object.keys(info).filter(key => key.endsWith('UsageDescription')); assert.equal(asked.length, 3);
  for (const key of asked) { assert.equal(chinese[key], info[key]); assert.doesNotMatch(english[key], /[\u4e00-\u9fff]/); }
  const scene = await read('ios/App/App/SceneDelegate.swift');
  assert.equal(info.UIApplicationShortcutItems.length, 3);
  for (const item of info.UIApplicationShortcutItems) {
    assert.ok(chinese[item.UIApplicationShortcutItemTitle] && english[item.UIApplicationShortcutItemTitle]);
    assert.ok(scene.includes('"' + item.UIApplicationShortcutItemType.split('.').at(-1) + '": "/'), item.UIApplicationShortcutItemType);
  }
});

test('the privacy manifest: no tracking, every kind of data with a purpose, a reason for UserDefaults', async () => {
  const manifest = plist(await read('ios/App/App/PrivacyInfo.xcprivacy'));
  assert.equal(manifest.NSPrivacyTracking, false); assert.deepEqual(manifest.NSPrivacyTrackingDomains, []);
  const kinds = manifest.NSPrivacyCollectedDataTypes.map(row => row.NSPrivacyCollectedDataType.replace('NSPrivacyCollectedDataType', ''));
  assert.deepEqual(kinds, ['Name', 'UserID', 'PhotosorVideos', 'AudioData', 'GameplayContent', 'OtherUserContent', 'ProductInteraction', 'PerformanceData', 'OtherDiagnosticData']);
  for (const row of manifest.NSPrivacyCollectedDataTypes) {
    assert.equal(row.NSPrivacyCollectedDataTypeTracking, false);
    const expected = row.NSPrivacyCollectedDataType === 'NSPrivacyCollectedDataTypeProductInteraction'
      ? ['NSPrivacyCollectedDataTypePurposeAppFunctionality', 'NSPrivacyCollectedDataTypePurposeProductPersonalization']
      : ['NSPrivacyCollectedDataTypePurposeAppFunctionality'];
    assert.deepEqual(row.NSPrivacyCollectedDataTypePurposes, expected);
  }
  assert.deepEqual(manifest.NSPrivacyAccessedAPITypes, [{ NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] }]);
});

test('a page\'s question is answered before anything closes it, and the review site is trusted but never a way out', async () => {
  const main = await read('ios/App/App/AppDelegate.swift'), panels = await read('ios/App/App/BuiONative.swift'), scene = await read('ios/App/App/SceneDelegate.swift');
  assert.ok(scene.includes('page.closePanels()') && !scene.includes('dismiss('));
  const close = main.slice(main.indexOf('func closePanels()'), main.indexOf('// MARK: - Opening pages'));
  assert.ok(close.indexOf('dialogs?.answerOpen()') > 0 && close.indexOf('exportPresentationPending = false') > 0);
  assert.ok(close.indexOf('dialogs?.answerOpen()') < close.indexOf('dismiss(animated: false)') && close.indexOf('exportPresentationPending = false') < close.indexOf('dismiss(animated: false)'));
  // Three kinds of question; each reply goes through Answer, which gives it once.
  assert.equal(panels.match(/let answer = Answer</g).length, 3);
  assert.doesNotMatch(panels.slice(panels.indexOf('runJavaScriptAlertPanelWithMessage')), /_ in completionHandler/);
  assert.match(main, /platformHosts: \[String\] \{[\s\S]{0,260}"app\.buioplatform\.com", "app2\.buioplatform\.com"\]/);
  assert.match(main, /static let demoHost = "buio-review\.onrender\.com"/);
  assert.match(main, /trustedHosts: \[String\] \{\s+platformHosts \+ \[Self\.demoHost\]/);
  assert.ok(panels.includes('owner.demoHost.openDemo()') && panels.includes('owner.demoHost.openSchool()'));
  assert.ok(panels.includes('owner.isPlatform(destination)'));
  const runtime = await read('web/runtime.js');
  for (const id of ['REVIEW-TEACHER', 'REVIEW-PUPIL']) assert.ok(runtime.includes(id), id);
  assert.match(main, /if cover != nil \{ perform\(#selector\(pageReady\), with: nil, afterDelay: 10\)/);
});

test('both shells print what the page asks for, from the main frame of the platform only', async () => {
  const main = await read('ios/App/App/AppDelegate.swift'), panels = await read('ios/App/App/BuiONative.swift'), android = await read('android/app/src/main/java/com/buioplatform/learning/MainActivity.java');
  const handler = panels.slice(panels.indexOf('final class BuiONativeHandler'));
  assert.ok(handler.indexOf('guard message.frameInfo.isMainFrame') < handler.indexOf('owner.printPage(title)'));
  assert.ok(main.includes('webView.viewPrintFormatter()') && main.includes('printer.present(from:'), 'an iPad needs a place to point at');
  assert.ok(android.includes('mainFrame ? parse(') && android.includes('createPrintDocumentAdapter(name)'));
});

test('icons and the start picture are complete and have no transparency where Apple forbids it', async () => {
  const icons = 'ios/App/App/Assets.xcassets/AppIcon.appiconset/', listed = JSON.parse(await read(icons + 'Contents.json')).images;
  assert.equal(listed.length, 3);
  assert.deepEqual((await readdir(new URL(icons, root))).sort(), ['Contents.json', ...listed.map(image => image.filename)].sort());
  for (const image of listed) assert.deepEqual(await png(icons + image.filename), { width: 1024, height: 1024, colour: 2 }, image.filename);
  const launch = 'ios/App/App/Assets.xcassets/LaunchMark.imageset/';
  for (const image of JSON.parse(await read(launch + 'Contents.json')).images) assert.equal((await png(launch + image.filename)).width, 200 * parseInt(image.scale));
  const board = await read('ios/App/App/Base.lproj/LaunchScreen.storyboard'); assert.ok(board.includes('image="LaunchMark"') && board.includes('name="LaunchPaper"'));
});

test('every file of the app is in the Xcode project once as a file and once in its build step', async () => {
  const project = await read('ios/App/App.xcodeproj/project.pbxproj');
  const ids = [...project.matchAll(/^\t\t([0-9A-F]{24}) .*= \{/gm)].map(match => match[1]); assert.equal(new Set(ids).size, ids.length, 'no ID twice');
  const known = new Set(ids);
  for (const [, id] of project.matchAll(/(?:fileRef = |^\t{4})([0-9A-F]{24}) \/\*/gm)) assert.ok(known.has(id), id + ' is used but not defined');
  assert.equal(project.split('{').length, project.split('}').length); assert.equal(project.split('(').length, project.split(')').length);
  for (const file of (await readdir(new URL('ios/App/App/', root))).filter(name => name.endsWith('.swift'))) assert.ok(project.includes(file + ' in Sources */,'), file);
  for (const name of ['PrivacyInfo.xcprivacy', 'InfoPlist.strings', 'Assets.xcassets', 'LaunchScreen.storyboard']) assert.ok(project.includes(name + ' in Resources */,'), name);
  for (const [, file] of project.matchAll(/path = "?([\w-]+\.lproj\/[\w.]+)"?;/g)) assert.ok(existsSync(new URL('ios/App/App/' + file, root)), file);
});

test('Android names only pictures and colours it has', async () => {
  const res = 'android/app/src/main/res/', styles = await read(res + 'values/styles.xml') + await read('android/app/src/main/AndroidManifest.xml'), colours = await read(res + 'values/colors.xml');
  for (const [, name] of styles.matchAll(/@color\/(\w+)/g)) assert.ok(colours.includes('name="' + name + '"'), name);
  for (const [, name] of styles.matchAll(/@mipmap\/(\w+)/g)) assert.ok(existsSync(new URL(res + 'mipmap-xxhdpi/' + name + '.png', root)), name);
  assert.doesNotMatch(styles, /@drawable/);
});

// Without these an app still opens, but its page for "no connection" quietly has only the times tables.
test('both shells keep the practice for the time without a network', async () => {
  const swift = await read('ios/App/App/BuiONative.swift'), java = await read('android/app/src/main/java/com/buioplatform/learning/PracticeStore.java'), activity = await read('android/app/src/main/java/com/buioplatform/learning/MainActivity.java');
  // The same two files, limit and answer on both sides, as web/practice.js asks for them.
  const page = await read('web/practice.js');
  assert.match(page, /'BuiOStored'/); assert.match(page, /answer === true/);
  for (const [name, source] of Object.entries({ swift, java })) {
    assert.match(source, /window\.BuiOStored\?\.\(/, name); assert.match(source, /4_000_000/, name); assert.match(source, /"lists"/, name); assert.match(source, /"results"/, name);
    // A write is answered with whether it worked, and a file that cannot be read is not an empty one.
    assert.match(source, /\? "true" : "false"/, name); assert.match(source, /return false/, name); assert.match(source, /= "null"/, name);
  }
  assert.match(swift, /isExcludedFromBackup = true/); assert.match(swift, /completeFileProtectionUntilFirstUserAuthentication/); assert.match(java, /getNoBackupFilesDir/);
  // The app's own page may use the touch and its practice; everything after this line is for the platform's pages.
  const handler = swift.slice(swift.indexOf('class BuiONativeHandler'), swift.indexOf('enum BuiOHaptics')), end = handler.indexOf('if local { return }');
  assert.ok(end > 0 && handler.indexOf('body["store"]') < end);
  for (const later of ['body["print"]', 'body["open"]', 'body["consent"]']) assert.ok(handler.indexOf(later) > end, later);
  assert.match(handler, /origin\.protocol == "capacitor" && origin\.host == "localhost"/);
  assert.ok(activity.indexOf('has("store")') < activity.indexOf('if (local.equals(origin.toString())) return;') && activity.indexOf('has("print")') > activity.indexOf('if (local.equals('));
  // What the page needs is in the app.
  for (const file of ['www/offline-practice.js', 'www/runtime.js']) assert.ok((await read(file)).length > 1000, file);
  assert.match(await read('www/runtime.js'), /function buioPractice/); assert.match(await read('www/offline.html'), /offline-practice\.js/);
});
