// The agent's own process: the full Pi agent, and the makers of PowerPoint, Word and Excel
// files. It is started by host.js with Node's permission lock on: it can read its own folder
// and nothing else, cannot write, cannot start programs, and holds no keys. Whatever it needs
// (an answer from the AI, a look-up, a file kept) it asks of the website over the message line.
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { createAgentSession, createCodemodeExtension, DefaultResourceLoader, ModelRuntime, SessionManager, SettingsManager } from '@earendil-works/pi-coding-agent';
import { InMemoryModelsStore } from '@earendil-works/pi-ai';
import { layoutDeck } from './layout.mjs';
import { makeLooks, makeWeb } from './deck.mjs';
import * as files from './files.mjs';

// Pi looks for settings in the folders above. Behind the lock, a file out of reach is no file.
const { existsSync } = fs;
fs.existsSync = file => { try { return existsSync(file); } catch { return false; } };
syncBuiltinESMExports();

const HOME = import.meta.dirname, PROVIDER = 'school', MODEL = 'school';
const jobs = new Map(), waiting = new Map(), streams = new Map();
let count = 0;
const tell = message => { if (process.connected) process.send(message); };
const ask = message => new Promise((resolve, reject) => { const id = ++count; waiting.set(id, { resolve, reject }); tell({ ...message, id }); });

// Pi believes it calls an AI service; the website makes the real call.
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url || input), body = init.body ?? (input.text ? await input.text() : '');
  if (url.hostname !== 'agent.invalid') throw new Error('This process has no network');
  const id = ++count;
  return new Promise((resolve, reject) => {
    let control, opened = false;
    const cancel = () => { if (!streams.delete(id)) return; tell({ kind: 'cancel', id }); const error = new DOMException('Aborted', 'AbortError'); if (opened) control.error(error); else reject(error); };
    init.signal?.addEventListener('abort', cancel, { once: true });
    const open = () => { if (opened) return; opened = true; resolve(new Response(new ReadableStream({ start(controller) { control = controller; }, cancel }), { headers: { 'Content-Type': 'text/event-stream' } })); };
    streams.set(id, {
      data(value) { open(); control.enqueue(new TextEncoder().encode(`data: ${value}\n\n`)); },
      end() { open(); control.close(); streams.delete(id); },
      refused(message) { streams.delete(id); if (opened) control.error(new Error(message)); else resolve(new Response(JSON.stringify({ error: { message } }), { status: 400, headers: { 'Content-Type': 'application/json' } })); },
    });
    tell({ kind: 'model', id, job: url.pathname.split('/')[1], body: JSON.parse(body) });
  });
};

const noKeys = { read: async () => undefined, list: async () => [], modify: async (_id, change) => change(undefined), delete: async () => {} };
const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };

async function start({ job, brief, tools, history }) {
  const runtime = await ModelRuntime.create({ credentials: noKeys, modelsPath: null, modelsStore: new InMemoryModelsStore(), allowModelNetwork: false, refreshOnCreate: false });
  runtime.registerProvider(PROVIDER, { baseUrl: `http://agent.invalid/${job}`, api: 'openai-completions', apiKey: 'none', models: [{ id: MODEL, name: 'AI', reasoning: false, input: ['text', 'image'], cost: usage.cost, contextWindow: 100000, maxTokens: 12000 }] });
  const model = runtime.getModel(PROVIDER, MODEL);
  const settingsManager = SettingsManager.inMemory({ defaultTools: ['+codemode'], compaction: { enabled: true }, retry: { enabled: false } });
  const resourceLoader = new DefaultResourceLoader({ cwd: HOME, agentDir: HOME, settingsManager, noExtensions: true, noSkills: true, noPromptTemplates: true, noThemes: true, noContextFiles: true, systemPrompt: brief,
    extensionFactories: [createCodemodeExtension({ mode: 'on', models: false })] });
  await resourceLoader.reload();
  const customTools = tools.map(tool => ({ label: tool.name, ...tool, execute: async (_call, args) => ask({ kind: 'tool', job, name: tool.name, args }) }));
  const allowed = [...tools.map(tool => tool.name), 'codemode'];
  const sessionManager = SessionManager.inMemory(HOME);
  for (const { role, text } of history) sessionManager.appendMessage({ role, content: [{ type: 'text', text }], timestamp: Date.now(), ...(role === 'assistant' ? { api: 'openai-completions', provider: PROVIDER, model: MODEL, usage, stopReason: 'stop' } : {}) });
  const { session } = await createAgentSession({ cwd: HOME, agentDir: HOME, modelRuntime: runtime, model, thinkingLevel: 'off', tools: allowed, customTools, resourceLoader, settingsManager, sessionManager });
  await session.bindExtensions({});
  // Pi's own tools for files and commands must never be on the list.
  const active = session.getActiveToolNames(), odd = active.filter(name => !allowed.includes(name));
  if (odd.length || !active.includes('codemode')) { session.dispose(); throw new Error(`Unexpected tools: ${odd.join() || 'no codemode'}`); }
  session.subscribe(event => {
    if (event.type === 'tool_execution_start') { if (event.toolName === 'codemode') tell({ kind: 'script', job, code: String(event.args?.code || '') }); }
    if (event.type === 'tool_execution_end' && event.toolName === 'codemode') tell({ kind: 'script', job, done: true, failed: event.isError, output: (event.result?.content || []).map(part => part.text || '').join('\n') });
    if (event.type === 'message_start' && event.message.role === 'assistant') tell({ kind: 'begin', job });
    if (event.type === 'message_update' && event.assistantMessageEvent.type === 'text_delta') tell({ kind: 'text', job, text: event.assistantMessageEvent.delta });
    if (event.type === 'message_end' && event.message.role === 'assistant') { const { content, stopReason, errorMessage } = event.message; tell({ kind: 'reply', job, text: content.filter(part => part.type === 'text').map(part => part.text).join('').trim(), calls: content.some(part => part.type === 'toolCall'), stopReason, error: errorMessage || '' }); }
  });
  jobs.set(job, { session, runtime });
  return { tools: active };
}
const close = async job => { const open = jobs.get(job); jobs.delete(job); if (!open) return; await open.session.abort().catch(() => {}); open.session.dispose(); await open.runtime.dispose(); };

/** Real names are in here only while a file is being written. */
async function make({ what, input }) {
  if (what === 'web') return makeWeb(input);
  if (what === 'looks') return makeLooks(input);
  if (what === 'slides') { const { pages, problems, advice } = layoutDeck(input); if (!pages.length) throw new Error('slides 不可留空'); return { count: pages.length, problems, advice, html: files.slidesHtml(pages), bytes: await files.writeSlides({ deck: input, pages }) }; }
  if (what === 'sheet') {
    const sheets = Array.isArray(input.sheets) ? input.sheets : [];
    const problems = [];
    for (const sheet of sheets) {
      if (!Array.isArray(sheet.columns) || !sheet.columns.length) problems.push(`工作表「${sheet.name || ''}」缺少欄名`);
      if (!Array.isArray(sheet.rows) || !sheet.rows.length) problems.push(`工作表「${sheet.name || ''}」沒有資料行`);
      if (sheet.rows?.some(row => row.length !== sheet.columns?.length)) problems.push(`工作表「${sheet.name || ''}」有些行的格數和欄數不同`);
      if (/<(?:br|div|span|table|p)\b/i.test(JSON.stringify([sheet.columns, sheet.rows]))) problems.push(`工作表「${sheet.name || ''}」含有 HTML 標籤，請改用純文字`);
    }
    return { count: sheets.length, problems, html: files.spreadsheetHtml(input), bytes: await files.writeSpreadsheet(input) };
  }
  const { doc, outline, notes, problems, advice, count } = files.prepareDocument(input, { asked: input._asked || '' });
  if (!doc.blocks.length) throw new Error('content 或 blocks 不可留空');
  return { count, problems, advice, notes, outline, html: files.documentHtml(doc), bytes: await files.writeDocument(doc, input._images || {}) };
}
const DO = {
  start, make,
  prompt: async ({ job, text, images = [] }) => { await jobs.get(job).session.prompt(text, { expandPromptTemplates: false, ...(images.length ? { images: images.map(data => ({ type: 'image', data, mimeType: 'image/jpeg' })) } : {}) }); },
  abort: async ({ job }) => { await jobs.get(job)?.session.abort(); },
  close: ({ job }) => close(job),
};
process.on('message', async message => {
  if (message.stream) { streams.get(message.stream)?.[message.kind](message.value); return; }
  if (message.answer) { const open = waiting.get(message.answer); waiting.delete(message.answer); if (message.error !== undefined) open?.reject(new Error(message.error)); else open?.resolve(message.value); return; }
  try { tell({ done: message.id, value: await DO[message.do](message) }); } catch (error) { tell({ done: message.id, error: String(error?.message || error) }); }
});
process.on('disconnect', () => process.exit(0));
tell({ kind: 'ready' });
