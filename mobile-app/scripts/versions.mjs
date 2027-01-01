import { readFile, writeFile } from 'node:fs/promises';

// mobile.config.json holds the version. The Xcode and Gradle projects follow it.
const FILES = [
  ['ios/App/App.xcodeproj/project.pbxproj', ({ version, buildNumber }) => [
    [/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`],
    [/CURRENT_PROJECT_VERSION = [^;]+;/g, `CURRENT_PROJECT_VERSION = ${buildNumber};`]]],
  ['android/app/build.gradle', ({ version, buildNumber }) => [
    [/versionName "[^"]+"/g, `versionName "${version}"`],
    [/versionCode \d+/g, `versionCode ${buildNumber}`]]]
];

export async function versions(root, settings, write) {
  if (!/^\d+\.\d+\.\d+$/.test(settings.version) || !Number.isInteger(settings.buildNumber) || settings.buildNumber < 1) {
    throw new Error('mobile.config.json needs a version such as 1.0.0 and a whole build number.');
  }
  const behind = [];
  for (const [file, rules] of FILES) {
    const url = new URL(file, root), before = await readFile(url, 'utf8');
    let after = before;
    for (const [pattern, text] of rules(settings)) {
      if (!before.match(pattern)) throw new Error(`${file} has no ${pattern}`);
      after = after.replace(pattern, text);
    }
    if (after === before) continue;
    behind.push(file);
    if (write) await writeFile(url, after);
  }
  return behind;
}
