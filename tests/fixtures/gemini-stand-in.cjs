'use strict';

// Preloaded only by the teacher model picker test, with an isolated fixture database.
const fs = require('node:fs');
const path = require('node:path');
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, init);
  const body = JSON.parse(init.body);
  const entry = { url, hasKey: init.headers['x-goog-api-key'] === 'gemini-stand-in', body };
  fs.appendFileSync(path.join(path.dirname(process.env.BUIO_JSON_DB_FILE), 'gemini.log'), JSON.stringify(entry) + '\n');
  const text = body.contents.at(-1).parts.map(part => part.text || '').join('');
  if (text.includes('額度')) return Response.json({ error: { message: 'gemini-stand-in' } }, { status: 429 });
  if (text.includes('地區')) return Response.json({ error: { message: 'User location is not supported' } }, { status: 400 });
  if (text.includes('金鑰')) return Response.json({ error: { message: 'API key not valid: gemini-stand-in' } }, { status: 400 });
  const packet = (parts, finishReason) => 'data: ' + JSON.stringify({ candidates: [{ content: { parts }, finishReason }] });
  const data = Buffer.from(packet([{ thought: true, text: 'hidden' }, { text: '第一' }]) + '\r\n\r\n' +
    packet([{ text: '句。' }], text.includes('長文') ? 'MAX_TOKENS' : 'STOP'));
  const split = data.indexOf('第') + 1;
  return new Response(new ReadableStream({ start(controller) {
    controller.enqueue(data.subarray(0, split));
    controller.enqueue(data.subarray(split));
    controller.close();
  } }), { headers: { 'Content-Type': 'text/event-stream' } });
};
