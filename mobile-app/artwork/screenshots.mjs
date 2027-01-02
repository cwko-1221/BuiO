// node artwork/screenshots.mjs <folder> [zh|en]: App Store pictures in the sizes Apple asks for, from the
// real pages with made-up accounts. Look at every picture before using it.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url)), require = createRequire(path.join(root, 'package.json'));
const { webkit } = require('playwright'), bcrypt = require('bcryptjs'), sharp = require('sharp');
if (!process.argv[2]) throw new Error('Name a folder for the pictures.');
const output = path.resolve(process.argv[2]), languages = process.argv[3] ? [process.argv[3]] : ['zh', 'en'];
const SIZES = { iphone: { width: 440, height: 956, scale: 3 }, ipad: { width: 1032, height: 1376, scale: 2 } }; // 1320 x 2868 and 2064 x 2752
const SCENES = [ // name, address, what to press, seconds to wait after it
  ['1-home', '/'], ['2-math', '/quiz.html'], ['3-science-lab', '/science-lab'],
  ['4-experiment', '/science-lab/material-changes/', null, 4], ['5-pet', '/pet', 'button:has-text("開始孵化"), button:has-text("Hatch")', 9]];
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'buio-pictures-')), file = path.join(temporary, 'db.json'), passwordhash = bcrypt.hashSync('pictures-only', 4);
await fs.writeFile(file, JSON.stringify({ studentStats: [], questionLogs: [], _logId: 0, users: [['ZH', '小星', 'zh-HK'], ['EN', 'Star', 'en-US']].flatMap(([id, name, language]) => Object.keys(SIZES).map(device => ({ studentid: id + device.toUpperCase(), name, role: 'student', classname: '4A', classno: 1, passwordhash, language }))) }));
const port = await new Promise(done => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); }), base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['server.js'], { cwd: root, windowsHide: true, stdio: 'ignore', env: { ...process.env, PORT: String(port), NODE_ENV: 'development', MOCK_AUTH: '0', ORIGINAL_PETS_ONLY: '1',
  BUIO_JSON_DB_FILE: file, SCIENCE_INQUIRY_MEDIA_DIR: path.join(temporary, 'media'), SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', REQUEST_METRICS_SAMPLE_RATE: '0' } });
let browser;
try {
  for (let i = 0; ; i++) { try { if ((await fetch(base + '/health/live')).ok) break; } catch { /* starting */ } if (i > 150) throw Error('The test server did not start'); await new Promise(done => setTimeout(done, 200)); }
  browser = await webkit.launch();
  for (const language of languages) for (const [device, size] of Object.entries(SIZES)) {
    const context = await browser.newContext({ baseURL: base, viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, hasTouch: true, locale: language === 'en' ? 'en-GB' : 'zh-HK',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 BuiOApp/1.0.0' });
    if (!(await context.request.post('/api/auth/login', { data: { studentId: (language + device).toUpperCase(), password: 'pictures-only' } })).ok()) throw Error('Login failed');
    const folder = path.join(output, language, device); await fs.mkdir(folder, { recursive: true });
    const page = await context.newPage();
    for (const [name, address, press, seconds = 0] of SCENES) {
      await page.goto(address, { waitUntil: 'load' }); await page.waitForTimeout(address === '/pet' || address === '/science-lab' ? 6000 : 2500);
      if (press) await page.locator(press).first().click({ timeout: 25000 });
      if (seconds) await page.waitForTimeout(seconds * 1000);
      if (address === '/science-lab/material-changes/') {
        await page.locator('#stage[data-kind="observe"] .observation-figure img').waitFor({ state: 'visible', timeout: 30000 });
        await page.waitForTimeout(800);
      }
      if (address === '/pet') await page.locator('[data-action="back-home"]:visible').first().waitFor({timeout:30000});
      // Apple refuses pictures with transparency.
      await sharp(await page.screenshot()).flatten({ background: '#fffdf8' }).removeAlpha().png().toFile(path.join(folder, name + '.png'));
    }
    await context.close(); console.log(`${language} ${device}: ${SCENES.length} pictures`);
  }
} finally { await browser?.close().catch(() => {}); server.kill(); await new Promise(done => setTimeout(done, 400)); await fs.rm(temporary, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
process.exit(process.exitCode ?? 0); // Playwright's WebKit can keep a handle open on Windows
