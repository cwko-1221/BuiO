import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { configuration } from './config.mjs';
import { versions } from './versions.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const { settings, capacitor, paired, review } = await configuration({
  backendUrl: process.env.BUIO_APP_URL,
  development: process.argv.includes('--dev')
});
await versions(new URL('../', import.meta.url), settings, true);
const output = path.join(root, 'www');
await mkdir(output, { recursive: true });
await writeFile(path.join(root, 'capacitor.config.json'), JSON.stringify(capacitor, null, 2) + '\n');
for (const file of ['offline.html', 'offline.css', 'offline.js', 'offline-practice.js', 'mark.png']) {
  await copyFile(path.join(root, 'web', file), path.join(output, file));
}
const mobileCSS = await readFile(path.join(root, 'web/mobile.css'), 'utf8');
const practice = await readFile(path.join(root, 'web/practice.js'), 'utf8');
const presentation = await readFile(path.join(root, 'web/presentation.js'), 'utf8');
let runtime = await readFile(path.join(root, 'web/runtime.js'), 'utf8');
for (const [mark, text] of [
  ["/* BUIO_MOBILE_CSS */ ''", JSON.stringify(mobileCSS).replaceAll('<', '\\u003c')],
  ['/* BUIO_PRESENTATION */', presentation],
  ['/* BUIO_PRACTICE */', practice],
  ["const VERSION = '0.0.0';", `const VERSION = ${JSON.stringify(settings.version)};`]
]) {
  if (runtime.split(mark).length !== 2) throw Error('web/runtime.js has no single place for ' + mark);
  runtime = runtime.replace(mark, () => text);
}
await writeFile(path.join(output, 'runtime.js'), runtime);
// A real local index is required by Capacitor. It also provides a useful
// fallback if the native bridge is started without a network connection.
await copyFile(path.join(root, 'web/offline.html'), path.join(output, 'index.html'));
await writeFile(path.join(output, 'settings.js'),
  `window.BuiOAppSettings = Object.freeze(${JSON.stringify({ backendUrl: settings.backendUrl, backupUrl: paired, reviewUrl: review, version: settings.version }).replaceAll('<', '\\u003c')});\n`);
const modules = JSON.parse(await readFile(path.join(root, 'modules.json'), 'utf8'));
await writeFile(path.join(output, 'app-manifest.json'), JSON.stringify({
  version: settings.version,
  mode: 'online',
  backendUrl: settings.backendUrl,
  bundledAssets: ['index.html', 'offline.html', 'offline.css', 'offline.js', 'offline-practice.js', 'mark.png', 'runtime.js', 'settings.js'],
  modules
}, null, 2) + '\n');
console.log(`Prepared ${settings.appName} ${settings.version}: ${settings.backendUrl}`);
console.log('The modules load over HTTPS from the platform; only the page for no connection is in the app.');

