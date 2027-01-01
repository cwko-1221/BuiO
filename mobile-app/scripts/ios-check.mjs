import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const read = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64e6 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args[0]} failed: ${(result.stderr || '').slice(-600)}`);
  return result.stdout.trim();
};
const plist = file => JSON.parse(read('plutil', ['-convert', 'json', '-o', '-', file]));

/** What App Store Connect would refuse, and what must never leave this computer in a release. macOS only. */
export function checkApp(app, settings, { buildNumber = String(settings.buildNumber), signed = false } = {}) {
  const file = name => path.join(app, name), info = plist(file('Info.plist'));
  assert.equal(info.CFBundleIdentifier, settings.appId, 'bundle ID');
  assert.equal(info.CFBundleShortVersionString, settings.version, 'version');
  assert.equal(info.CFBundleVersion, buildNumber, 'build number');
  assert.deepEqual(info.CFBundleSupportedPlatforms, ['iPhoneOS'], 'a build for real devices');
  assert.ok([26, 27].includes(Number(/\d+/.exec(info.DTSDKName)[0])), 'iOS 26 or 27 SDK, got ' + info.DTSDKName);
  assert.ok(parseFloat(info.MinimumOSVersion) >= 15, 'minimum iOS');
  assert.equal(info.ITSAppUsesNonExemptEncryption, false, 'export compliance answer');
  assert.ok(info.UILaunchStoryboardName && ['', 'Base.lproj/'].some(folder => existsSync(file(folder + info.UILaunchStoryboardName + '.storyboardc'))), 'launch screen');
  assert.equal(info.CFBundleIcons?.CFBundlePrimaryIcon?.CFBundleIconName, 'AppIcon', 'app icon');
  assert.ok(JSON.parse(read('xcrun', ['assetutil', '--info', file('Assets.car')])).some(row => row.Name === 'AppIcon'), 'app icon in the asset catalogue');
  for (const key of ['NSCameraUsageDescription', 'NSMicrophoneUsageDescription', 'NSPhotoLibraryUsageDescription']) {
    assert.ok(info[key]?.length > 10, key);
    for (const language of ['zh-Hant', 'en']) assert.ok(plist(file(language + '.lproj/InfoPlist.strings'))[key]?.length > 10, `${key} in ${language}`);
  }
  const privacy = plist(file('PrivacyInfo.xcprivacy'));
  assert.equal(privacy.NSPrivacyTracking, false, 'privacy manifest: tracking');
  assert.ok(privacy.NSPrivacyCollectedDataTypes.length && privacy.NSPrivacyAccessedAPITypes.length, 'privacy manifest');
  const capacitor = JSON.parse(readFileSync(file('capacitor.config.json'), 'utf8'));
  assert.equal(capacitor.server.url, settings.backendUrl, 'platform address');
  assert.equal(capacitor.server.cleartext, false); assert.equal(capacitor.ios.webContentsDebuggingEnabled, false);
  for (const name of ['runtime.js', 'settings.js', 'offline.html', 'mark.png']) assert.ok(existsSync(file('public/' + name)), 'public/' + name);
  assert.doesNotMatch(readFileSync(file('public/settings.js'), 'utf8'), /127\.0\.0\.1|localhost/, 'no test address');
  assert.equal(read('xcrun', ['lipo', '-archs', file(info.CFBundleExecutable)]), 'arm64');
  if (signed) {
    read('codesign', ['--verify', '--deep', '--strict', app]);
    const profile = path.join(app, 'embedded.mobileprovision');
    const words = read('security', ['cms', '-D', '-i', profile]);
    assert.doesNotMatch(words, /<key>ProvisionedDevices<\/key>|<key>ProvisionsAllDevices<\/key>/, 'an App Store profile');
    const rights = read('codesign', ['-d', '--entitlements', '-', '--xml', app]);
    assert.doesNotMatch(rights, /<key>get-task-allow<\/key>\s*<true\/>/, 'not a development build');
    assert.ok(rights.includes('.' + settings.appId + '</string>'), 'signed for this app');
  }
  return { bundleId: info.CFBundleIdentifier, version: info.CFBundleShortVersionString, build: info.CFBundleVersion, sdk: info.DTSDKName, minimumOS: info.MinimumOSVersion, signed };
}
