// Builds, signs, checks and, with --upload, sends one build to App Store Connect. Runs only in the release
// workflow. The key comes from the environment, lives in a temporary folder and is removed at the end.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkApp } from './ios-check.mjs';
import { validationSummary } from './release-parts.mjs';
import { releaseInputs, exportOptions, publicPages, telling } from './release-parts.mjs';

if (process.platform !== 'darwin') throw new Error('A release is built on macOS only.');
const upload = process.argv.includes('--upload');
const root = fileURLToPath(new URL('../', import.meta.url));
const settings = JSON.parse(readFileSync(path.join(root, 'mobile.config.json'), 'utf8'));
const { key, keyId, issuerId, teamId, appleId, buildNumber } = releaseInputs(process.env);
const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('ASC_') && name !== 'APPLE_TEAM_ID'));
const temporary = mkdtempSync(path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'buio-release-'));

function run(title, command, args) {
  console.log('\n== ' + title);
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', maxBuffer: 512e6, env: clean });
  if (result.error) throw result.error;
  const output = `${result.stdout}\n${result.stderr}`;
  // The whole log names the account; print only what helps.
  const hidden = [keyId, issuerId, teamId];
  if (args.includes('--output-format')) {
    let summary;
    try { summary = validationSummary(result.stdout, hidden); }
    catch { throw new Error('Apple validation returned unreadable JSON.'); }
    for (const message of summary.messages) console.log('Apple validation ' + message);
    if (summary.failed) throw new Error('Apple validation reported errors.');
  } else for (const line of telling(output, hidden)) console.log(line);
  // altool has returned success after a refused upload in the past.
  if (result.status !== 0 || /UPLOAD FAILED|VERIFY FAILED|Validation failed/i.test(output)) throw new Error(`${title} failed (${result.status}).`);
  return output;
}

try {
  const pages = await publicPages(settings.backendUrl, fetch, { fallbackOrigin: settings.backupUrl });
  if (pages.length) { if (upload) throw new Error(pages.join('\n')); console.log('Before the upload:\n' + pages.join('\n')); }

  const keyFile = path.join(temporary, `AuthKey_${keyId}.p8`), archive = path.join(temporary, 'App.xcarchive'), exported = path.join(temporary, 'export');
  writeFileSync(keyFile, key, { mode: 0o600 });
  const options = path.join(temporary, 'ExportOptions.plist');
  writeFileSync(options, exportOptions(teamId));
  // Signing happens at the export only. Signing the archive too would ask for a development
  // certificate and a registered device, which this account does not need.
  run('Build', 'xcodebuild', ['archive', '-project', 'ios/App/App.xcodeproj', '-scheme', 'App', '-configuration', 'Release',
    '-destination', 'generic/platform=iOS', '-archivePath', archive, `CURRENT_PROJECT_VERSION=${buildNumber}`,
    'CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'CODE_SIGN_IDENTITY=']);
  console.log(checkApp(path.join(archive, 'Products/Applications/App.app'), settings, { buildNumber }));
  run('Sign', 'xcodebuild', ['-exportArchive', '-archivePath', archive, '-exportPath', exported, '-exportOptionsPlist', options,
    '-allowProvisioningUpdates', '-authenticationKeyPath', keyFile, '-authenticationKeyID', keyId, '-authenticationKeyIssuerID', issuerId]);
  const ipa = path.join(exported, readdirSync(exported).find(name => name.endsWith('.ipa')) || 'missing.ipa');
  const opened = path.join(temporary, 'opened');
  run('Open the signed file', 'ditto', ['-x', '-k', ipa, opened]);
  const facts = checkApp(path.join(opened, 'Payload/App.app'), settings, { buildNumber, signed: true });
  console.log(facts);
  // altool finds AuthKey_<id>.p8 by itself in this folder.
  clean.API_PRIVATE_KEYS_DIR = temporary;
  const account = ['--api-key', keyId, '--api-issuer', issuerId];
  run('Ask Apple to check it', 'xcrun', ['altool', '--validate-app', ipa, '--platform', 'ios', '--output-format', 'json', ...account]);
  if (upload) run('Send it to App Store Connect', 'xcrun', ['altool', '--upload-package', ipa, '--platform', 'ios', '--apple-id', appleId,
    '--bundle-id', settings.appId, '--bundle-version', buildNumber, '--bundle-short-version-string', settings.version, ...account]);
  const words = upload ? `Sent ${facts.version} (${facts.build}). Apple now processes it; it then appears under TestFlight.`
    : `Checked ${facts.version} (${facts.build}). Apple validation completed. No TestFlight upload was requested.`;
  console.log('\n' + words);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, words + '\n');
} finally { rmSync(temporary, { recursive: true, force: true }); }
