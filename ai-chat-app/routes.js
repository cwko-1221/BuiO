'use strict';

// AI 聊天助手: a teacher asks, the answer is written out as the AI produces it.
const express = require('express');
const { requireAuth, requireTeacher } = require('../math-app/middleware/auth');
const workersAi = require('../shared/workers-ai');
const repo = require('./repository');
const privacy = require('./privacy');

const router = express.Router();
const MAX_TEXT = 8000;      // one question, long enough for a pasted lesson text
const MEMORY = 14000;       // how much of the conversation goes back to the AI, in characters
const run = fn => async (req, res, next) => { try { res.type('json').send(JSON.stringify({ success: true, ...await fn(req, res) })); } catch (error) { next(error); } };
const me = req => req.session.studentId;
const { fail } = workersAi;

// One answer at a time for each teacher. It is finished and kept even when the
// tablet goes to sleep half way, so the page can pick it up again.
const working = new Map();

const today = () => new Intl.DateTimeFormat('zh-HK', { timeZone: 'Asia/Hong_Kong', dateStyle: 'full' }).format(new Date());
const brief = () => `你是香港一所小學的教師助手，協助老師備課、出題、寫文件和解答問題。今天是${today()}。
- 用香港通行的繁體中文書面語和香港學校慣用的說法（例如「小三」「工作紙」「質素」「資訊科技」）；老師用英文提問，或要求英文內容時，用自然的英式英文。
- 直接給可以使用的內容，不要客套開場，不要重複問題，也不要在結尾問還需要甚麼。按要求的長度作答；沒有要求時盡量精簡。
- 內容要切合香港小學課程和學生年齡。數學題要逐步計算核對，附上的答案必須正確。
- 適當使用標題、列點和表格。不要用 LaTeX，算式直接寫成 3 × 4 = 12、3/4 這類文字。
- 你不能上網，也不知道最新消息。沒有把握的資料要說明「請核實」，不要虛構書名、網址、政策或數據。
- 不要要求提供學生的姓名或個人資料。涉及學生安全、健康或情緒危機時，提醒老師按學校程序聯絡社工或相關人員。`;

function history(messages) {
  const picked = [];
  let size = 0;
  for (const message of [...messages].reverse()) {
    size += message.text.length;
    if (picked.length && size > MEMORY) break;
    picked.unshift(message);
  }
  while (picked.length > 1 && picked[0].role !== 'user') picked.shift();
  // A question that never got its answer joins the one after it: turns must alternate.
  const turns = [];
  for (const { role, text } of picked) { const last = turns.at(-1); if (last?.role === role) last.content += `\n\n${text}`; else turns.push({ role, content: text }); }
  return turns;
}

async function answer(chat, job) {
  const body = { messages: [{ role: 'system', content: brief() }, ...history(chat.messages)], max_completion_tokens: 4000, temperature: 0.6, chat_template_kwargs: { enable_thinking: false } };
  const { textModels } = workersAi.settings();
  for (const [i, model] of textModels.entries()) {
    try {
      for await (const part of workersAi.stream(model, body, { signal: job.stop.signal, timeoutMs: 150000 })) {
        if (part.text) { job.text += part.text; job.tell({ text: part.text }); }
        if (part.end === 'length') job.cut = 'length';
      }
      if (!job.text.trim() && !job.stop.signal.aborted) fail('AI 給出的內容不完整，請再試一次。', 502, 'AI_FORMAT');
      return;
    } catch (error) {
      // Another model may take over only before the first word has been shown.
      if (job.text || i === textModels.length - 1 || !['AI_MODEL', 'AI_BUSY', 'AI_TIMEOUT', 'AI_REJECTED', 'AI_FORMAT'].includes(error.code)) throw error;
    }
  }
}

router.use(requireAuth, requireTeacher);

router.get('/', run(async req => ({ account: me(req), ready: workersAi.configured(), keep: repo.KEEP, chats: await repo.list(me(req)) })));
router.get('/:id', run(async req => {
  const chat = await repo.get(req.params.id, me(req)) || fail('找不到這個對話。', 404, 'NO_CHAT');
  const job = working.get(me(req));
  return { chat, ...(job?.id === chat.id ? { busy: true, text: job.text } : {}) };
}));
router.delete('/:id', run(async req => {
  const job = working.get(me(req));
  if (job?.id === req.params.id) job.stop.abort();
  await repo.remove(req.params.id, me(req));
  return {};
}));
router.post('/stop', run(async req => { working.get(me(req))?.stop.abort(); return {}; }));

router.post('/send', async (req, res, next) => {
  const owner = me(req);
  let job, beat;
  try {
    const { chat: id, again } = req.body || {};
    const text = again ? '' : String(req.body?.text ?? '').replace(/\u0000/g, '').trim();
    if (!again && !text) fail('請先輸入內容。', 400, 'EMPTY');
    if (text.length > MAX_TEXT) fail(`內容太長，最多 ${MAX_TEXT} 字。`, 400, 'TOO_LONG');
    if (!workersAi.configured()) fail('AI 未設定。請管理員加入 Cloudflare 帳戶編號和 Workers AI 金鑰。', 503, 'AI_NOT_SET');
    if (working.has(owner)) fail('上一個回答還未完成，請稍等或先按停止。', 409, 'WORKING');
    // Held before the first wait, so two quick taps cannot both begin.
    job = { id: id || '', text: '', cut: '', stop: new AbortController(), tell() {} };
    working.set(owner, job);
    if (text) {
      const { found, safe } = privacy.check(text, await repo.pupilNames());
      if (found.length) {
        res.status(422).type('json').send(JSON.stringify({ success: false, code: 'NAMES', message: '內容有學生的個人資料，不會傳送給 AI。', names: found.slice(0, 10), safe }));
        return;
      }
    }
    let chat;
    if (id) {
      chat = await repo.get(id, owner) || fail('找不到這個對話。', 404, 'NO_CHAT');
      if (again) { while (chat.messages.at(-1)?.role === 'assistant') chat.messages.pop(); if (!chat.messages.length) fail('請先輸入內容。', 400, 'EMPTY'); }
      else {
        if (chat.messages.length >= repo.MAX_MESSAGES) fail('這個對話已很長，請開新對話。', 400, 'FULL');
        chat.messages.push({ role: 'user', text });
        await repo.save(chat.id, owner, chat.messages);
      }
    } else {
      if (again) fail('找不到這個對話。', 404, 'NO_CHAT');
      chat = await repo.create(owner, text.replace(/\s+/g, ' ').slice(0, 60), [{ role: 'user', text }]);
    }
    job.id = chat.id;

    // no-transform keeps the words from being held back to be compressed.
    res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'private, no-store, no-transform', 'X-Accel-Buffering': 'no' });
    job.tell = event => { if (!res.destroyed && !res.writableEnded) res.write(`data: ${JSON.stringify(event)}\n\n`); };
    res.on('error', () => {});
    job.tell({ chat: { id: chat.id, title: chat.title } });
    beat = setInterval(() => { if (!res.destroyed && !res.writableEnded) res.write(': \n\n'); }, 15000);
    let problem = null;
    try { await answer(chat, job); } catch (error) { problem = error; if (!error.expected) console.error('[ai-chat]', error); }
    if (job.stop.signal.aborted) job.cut = 'stopped'; else if (problem && job.text) job.cut = 'lost';
    if (job.text.trim()) await repo.save(chat.id, owner, [...chat.messages, { role: 'assistant', text: job.text.trim(), ...(job.cut ? { cut: job.cut } : {}) }]);
    job.tell(problem && !job.text ? { error: problem.code || 'FAILED' } : { done: true, cut: job.cut });
    res.end();
  } catch (error) {
    if (!res.headersSent) return next(error);
    console.error('[ai-chat]', error);
    job?.tell({ error: 'FAILED' });
    res.end();
  } finally {
    clearInterval(beat);
    if (job && working.get(owner) === job) working.delete(owner);
  }
  return undefined;
});

router.use((error, _req, res, next) => {
  if (!error.expected) return next(error);
  return res.status(error.status || 400).json({ success: false, code: error.code, message: error.message });
});

module.exports = router;
