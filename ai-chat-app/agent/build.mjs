// Packs Pi and the file makers into ai-chat-app/agent/dist, which is what the website runs.
//   cd ai-chat-app/agent && npm install --ignore-scripts && npm run build
// The result is kept in git, so the website installs none of these packages.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const here = import.meta.dirname, out = process.env.AGENT_DIST || path.join(here, 'dist'), from = process.env.AGENT_MODULES || path.join(here, 'node_modules');
const { rolldown } = createRequire(path.join(here, '../../pet-app/package.json'))('rolldown');
const modules = path.resolve(from), pi = path.join(modules, '@earendil-works');
fs.rmSync(out, { recursive: true, force: true });
// What Pi has for a terminal, for loading add-ons and for other AI services is left out.
const EMPTY = /[\\/]node_modules[\\/](?:highlight\.js|lovely-mermaid|@silvia-odwyer|@aws-sdk|@aws|@smithy|@google|google-auth-library|@anthropic-ai|@mistralai|jiti|undici)[\\/]|[\\/]unpdf[\\/]dist[\\/]pdfjs-(?:jbig2|openjpeg|decoders)/;
const NOTHING = 'const nothing = new Proxy(function () {}, { get: (_, key) => (key === "then" || typeof key === "symbol" ? undefined : nothing), apply: () => nothing, construct: () => ({}) }); export default nothing;';
// Pi's front door also opens its whole terminal program; only the parts pi.mjs uses are taken.
const PARTS = [['core/sdk', 'createAgentSession'], ['core/resource-loader', 'DefaultResourceLoader'], ['core/model-runtime', 'ModelRuntime'], ['core/session-manager', 'SessionManager'], ['core/settings-manager', 'SettingsManager'], ['extensions/codemode/index', 'createCodemodeExtension']];
// Of the web package only its questions to Exa: no settings file, and a key only from the website's own settings, never from a command.
const KEY = 'export const resolveCredential = async ({ environmentValue }) => environmentValue?.trim() || null; export const hasCredentialSource = ({ environmentValue }) => Boolean(environmentValue?.trim()); export const redactCredential = (text, key) => (key ? String(text).replaceAll(key, "***") : String(text));';
const slim = { name: 'slim',
  resolveId: (id, by) => (id === '@earendil-works/pi-coding-agent' && by?.endsWith('pi.mjs') ? '\0parts' : null),
  load(id) {
    if (id === WEB) return { code: fs.readFileSync(id, 'utf8').replace(/'[^']*(pi-web-access\/[^']+)'/, (_, file) => JSON.stringify(path.join(modules, file).replaceAll('\\', '/'))), moduleType: 'js' };
    if (id === '\0parts') return PARTS.map(([file, name]) => `export { ${name} } from ${JSON.stringify(path.join(pi, 'pi-coding-agent/dist', `${file}.js`).replaceAll('\\', '/'))};`).join('\n');
    if (/pi-web-access[\\/]credential-source\.ts$/.test(id)) return { code: KEY, moduleType: 'js' };
    return EMPTY.test(id) ? { code: NOTHING, moduleType: 'js' } : null;
  },
  transform(code, id) {
    // Pi's own sign-in to Google is never used here, so its identity stays out.
    if (/pi-coding-agent[\\/]dist[\\/]core[\\/]client-identity\.js$/.test(id)) return { code: code.replace(/(client(?:Id|Secret)\s*:\s*)(["'`])[^"'`]*\2/g, '$1""') };
    if (/pi-web-access[\\/]utils\.ts$/.test(id)) { const at = 'export function getWebSearchConfigDir(): string {'; if (!code.includes(at)) throw new Error('pi-web-access has changed: look again at where it reads its settings'); return { code: code.replace(at, `${at}\n\treturn "no-settings-here";`) }; }
    return code.includes('.resolve("quickjs-wasi/quickjs.wasm")') ? { code: code.replaceAll('createRequire(import.meta.url).resolve("quickjs-wasi/quickjs.wasm")', '__url.fileURLToPath(new URL("./quickjs.wasm", import.meta.url))').replace(/^/, 'import * as __url from "node:url";\n') } : null; } };
const WEB = path.join(here, 'web.mjs');
const made = [], used = new Set();
for (const [input, name] of [[path.join(here, 'pi.mjs'), 'pi'], [path.join(here, 'read.mjs'), 'read'], [WEB, 'web'], [path.join(pi, 'pi-coding-agent/dist/extensions/codemode/worker.js'), 'codemode-worker']]) {
  const bundle = await rolldown({ input: { [name]: input }, platform: 'node', resolve: { modules: [modules, 'node_modules'] }, logLevel: 'silent', external: [/^node:/],
    transform: { define: { PI_BUNDLED_NODE: 'true' } }, shimMissingExports: true, plugins: [slim] });
  const { output } = await bundle.write({ dir: out, format: 'esm', minify: true, entryFileNames: name === 'codemode-worker' ? '[name].js' : '[name].mjs', chunkFileNames: '[name]-[hash].mjs', comments: false });
  await bundle.close();
  for (const chunk of output) { made.push([chunk.fileName, chunk.code?.length || 0]); for (const id of chunk.moduleIds || []) { const found = /node_modules[\\/]((?:@[^\\/]+[\\/])?[^\\/]+)/g, all = [...id.matchAll(found)]; if (all.length) used.add(id.slice(0, all.at(-1).index + all.at(-1)[0].length)); } }
}
for (const [file] of made) if (/GOCSPX-|\d+-\w+\.apps\.googleusercontent\.com|sk-ant-[\w-]{20}|AIza[\w-]{30}/.test(fs.readFileSync(path.join(out, file), 'utf8'))) throw new Error(`A key or sign-in identity is packed into ${file}`);
fs.copyFileSync(path.join(modules, 'quickjs-wasi/quickjs.wasm'), path.join(out, 'quickjs.wasm'));
// Tables for older Chinese PDF files that do not carry their own.
const cmaps = path.join(modules, 'pdfjs-dist/cmaps');
fs.mkdirSync(path.join(out, 'cmaps'));
for (const file of fs.readdirSync(cmaps)) if (/^(?:Adobe-(?:CNS1|GB1)|B5|CNS|ET|HK|GB|UniCNS|UniGB|LICENSE|Identity)/i.test(file)) fs.copyFileSync(path.join(cmaps, file), path.join(out, 'cmaps', file));
used.add(path.join(modules, 'pdfjs-dist'));
const notices = [...used].sort().map(dir => { const { name, version, license } = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')), file = fs.readdirSync(dir).find(item => /^licen[cs]e/i.test(item)); return `${name} ${version} (${license})\n${file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : ''}`; });
const deck = path.join(here, 'deck');
for (const [name, file] of [['The looks of the web presentations', 'LICENSE-designs.txt'], ['HarfBuzz, which cuts the typefaces', 'LICENSE-harfbuzzjs.txt'], ...['round: Huninn', 'hand: Iansui', 'pixel: Cubic 11', 'serif: Noto Serif HK', 'sans: Noto Sans HK'].map(item => [`Typeface ${item}, with fewer characters`, `fonts/OFL-${item.split(':')[0]}.txt`])]) notices.push(`${name}\n${fs.readFileSync(path.join(deck, file), 'utf8').trim()}`);
fs.writeFileSync(path.join(out, 'LICENSES.txt'), `${notices.join('\n\n----------\n\n')}\n`);
console.log(made.map(([name, size]) => `${name} ${(size / 1024).toFixed(0)} KB`).join('\n'), `\n${used.size} packages`);
// Pi reads its name and version from beside itself.
const { name, version, piConfig } = JSON.parse(fs.readFileSync(path.join(pi, 'pi-coding-agent/package.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name, version, type: 'module', piConfig }));
