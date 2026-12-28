// The trial page. Open to this computer only:  npm start   then http://localhost:3400
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { lab, root } from './lib/school.mjs';
import { ready } from './lib/account.mjs';
import { openMemory } from './lib/memory.mjs';
import { openAgent, MODELS } from './lib/agent.mjs';
import { skills } from './lib/skills.mjs';

const PORT = Number(process.env.LAB_PORT) || 3400, memory = openMemory();
const viewers = new Set();
const send = change => { const line = `data: ${JSON.stringify(change)}\n\n`; for (const res of viewers) res.write(line); };
const whole = () => ({ messages: agent.state.messages, files: agent.files(), plan: agent.state.plan, busy: agent.state.busy, model: agent.state.model, neurons: Math.round(agent.state.neurons), memory: memory.all() });
const open = () => openAgent({ memory, model: MODELS[0].id, baseUrl: process.env.LAB_AI_URL || '', tell: change => send(change.all ? { all: whole() } : change) });
let agent = await open();

const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml' };
const KIND = { slides: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', document: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', sheet: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const reply = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };
const asset = (res, file) => fs.readFile(file, (error, data) => { if (error) return reply(res, 404, { error: '找不到' }); res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(file.endsWith('.html') ? { 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" } : {}) }); res.end(data); });
async function body(req) { let raw = ''; req.setEncoding('utf8'); for await (const part of req) { raw += part; if (raw.length > 60000) throw new Error('內容太長'); } return JSON.parse(raw || '{}'); }

http.createServer(async (req, res) => {
  try {
    // Another web page must not be able to drive this one.
    if (!new RegExp(`^(localhost|127\\.0\\.0\\.1):${PORT}$`).test(req.headers.host || '')) return reply(res, 403, { error: '不允許' });
    const { pathname } = new URL(req.url, 'http://localhost'), file = /^\/file\/(\w+)(\/preview)?$/.exec(pathname);
    if (req.method === 'POST') {
      if (!/^application\/json/.test(req.headers['content-type'] || '') || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return reply(res, 403, { error: '不允許' });
      const input = await body(req);
      if (pathname === '/ask') {
        const text = String(input.text || '').trim().slice(0, 8000);
        if (!text) return reply(res, 400, { error: '請輸入工作內容' });
        if (!ready && !process.env.LAB_AI_URL) return reply(res, 503, { error: '.env 沒有測試用的 Cloudflare 帳戶（CLOUDFLARE_ACCOUNT_ID2 和 CLOUDFLARE_AI_TOKEN2）' });
        void agent.ask(text, MODELS.some(item => item.id === input.model) ? input.model : undefined).catch(error => console.error('[agent-lab]', error));
        return reply(res, 200, { ok: true });
      }
      if (pathname === '/stop') { await agent.stop(); return reply(res, 200, { ok: true }); }
      if (pathname === '/new') { await agent.close(); agent = await open(); send({ all: whole() }); return reply(res, 200, { ok: true }); }
      if (pathname === '/forget') { memory.remove(Number(input.at)); send({ memory: memory.all() }); return reply(res, 200, { ok: true }); }
      return reply(res, 404, { error: '找不到' });
    }
    if (pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      res.write(`data: ${JSON.stringify({ models: MODELS, skills: skills.map(({ label, description }) => ({ label, description })), all: whole() })}\n\n`);
      viewers.add(res); req.on('close', () => viewers.delete(res)); return;
    }
    if (file) {
      const found = agent.file(file[1]);
      if (!found) return reply(res, 404, { error: '檔案已不存在' });
      if (file[2]) return reply(res, 200, { html: found.html });
      res.writeHead(200, { 'Content-Type': KIND[found.kind], 'Content-Length': found.data.length, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(found.name)}` });
      return res.end(found.data);
    }
    if (pathname === '/') return asset(res, path.join(lab, 'public', 'index.html'));
    if (/^\/shared\/(theme|icons)\.css$/.test(pathname)) return asset(res, path.join(root, pathname));
    if (pathname === '/markdown.js') return asset(res, path.join(root, 'ai-chat-app', 'public', 'js', 'markdown.js'));
    if (/^\/(app\.js|app\.css)$/.test(pathname)) return asset(res, path.join(lab, 'public', pathname));
    reply(res, 404, { error: '找不到' });
  } catch (error) { if (!res.headersSent) reply(res, 400, { error: String(error.message || error).slice(0, 200) }); else res.end(); }
}).listen(PORT, '127.0.0.1', () => console.log(`[agent-lab] http://localhost:${PORT}`));
