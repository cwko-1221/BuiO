import { readdir, appendFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

if (process.platform !== 'darwin') throw new Error('Xcode selection must run on a macOS host.');
// 26 while the runner has it: with the iOS 27 SDK an iPad ignores UIRequiresFullScreen (Apple TN3192), so the
// first build with 27 needs a test on an iPad. Apple asks for the iOS 27 SDK from about April 2027 (developer.apple.com/news/upcoming-requirements); set XCODE_MAJOR=27 then.
const wanted = process.env.XCODE_MAJOR ? [Number(process.env.XCODE_MAJOR)] : [26, 27];
const versions = (await readdir('/Applications'))
  .map(name => ({ name, parts: /^Xcode_(\d+)(?:\.(\d+))?(?:\.(\d+))?\.app$/.exec(name) }))
  .filter(row => row.parts && wanted.includes(Number(row.parts[1])))
  .sort((a, b) => {
    const major = wanted.indexOf(Number(a.parts[1])) - wanted.indexOf(Number(b.parts[1]));
    if (major) return major;
    for (let i = 1; i <= 3; i++) {
      const difference = Number(b.parts[i] || 0) - Number(a.parts[i] || 0);
      if (difference) return difference;
    }
    return 0;
  });
if (!versions.length) throw new Error(`This runner has no Xcode ${wanted.join(' or ')}. Choose a runner that has it.`);
const developer = `/Applications/${versions[0].name}/Contents/Developer`;
if (process.env.GITHUB_ENV) await appendFile(process.env.GITHUB_ENV, `DEVELOPER_DIR=${developer}\n`);
const result = spawnSync('xcodebuild', ['-version'], {
  env: { ...process.env, DEVELOPER_DIR: developer }, stdio: 'inherit'
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);

