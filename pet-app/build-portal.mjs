import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const outDir = process.env.BUIO_PORTAL_DIST || path.join(root, 'tmp', 'portal-dist');
const jsEntry = 'src/portal-entry.js';
const result = await build({
  root, base: '/portal-assets/', publicDir: false, configFile: false,
  build: {
    outDir, emptyOutDir: true, target: ['safari13.1', 'chrome87', 'firefox78'], modulePreload: false,
    rolldownOptions: { input: path.join(root, jsEntry) },
  },
});
const output = Array.isArray(result) ? result[0].output : result.output;
const entry = output.find(file => file.type === 'chunk' && file.isEntry);
const css = (await Promise.all(['shared/loading.css', 'src/styles.css'].map(file => readFile(path.join(root, file), 'utf8')))).join('\n');
const stylesheet = 'assets/portal-' + createHash('sha256').update(css).digest('hex').slice(0, 20) + '.css';
await writeFile(path.join(outDir, stylesheet), css);

const source = await readFile(path.join(root, 'index.html'), 'utf8');
const document = source
  .replace(/^\s*<script defer src="\/shared\/(?:loading\.js|i18n\.js|i18n\/hub-shell\.js|reliable-request\.js)\?[^"]+"><\/script>\s*$/gm, '')
  .replace(/^\s*<link rel="stylesheet" href="\/shared\/loading\.css\?[^"]+"[^>]*>\s*$/gm, '')
  .replaceAll('/src/main.js', '/portal-assets/' + entry.fileName)
  .replace('/src/styles.css', '/portal-assets/' + stylesheet);
await writeFile(path.join(outDir, 'index.html'), document);
