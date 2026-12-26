'use strict';
// Like Azure, it reports a bookmark that follows a pause before that pause.
// Loaded before the server in tests (node --require), so no test ever uses the real
// Azure allowance. Hums for as long as the words would take, reports each bookmark,
// and notes every request in BUIO_SPEECH_LOG.
const fs = require('node:fs');
const azure = require('../../online-homework-app/lib/azure-voice');
azure.configured = () => true;
azure.speakSsml = async ssml => {
  if (process.env.BUIO_SPEECH_LOG) fs.appendFileSync(process.env.BUIO_SPEECH_LOG, `${ssml}\n`);
  if (/讀不到|ph="m 4"/.test(ssml)) throw new Error('websocket error 401');
  const marks = {}, hums = [];
  let at = 0, paused = 0;
  for (const piece of ssml.match(/<[^>]+>|[^<]+/g)) {
    const mark = /^<bookmark mark="([^"]+)"/.exec(piece), rest = /^<break time="(\d+)ms"/.exec(piece);
    if (mark) marks[mark[1]] = at - paused;
    else if (rest) { paused = Number(rest[1]); at += paused; }
    else if (piece[0] !== '<') { paused = 0; hums.push([at, at + piece.length * 120]); at += piece.length * 120; }
  }
  const pcm = Buffer.alloc(Math.round(at * 24) * 2);
  for (const [from, to] of hums) for (let i = Math.round(from * 24); i < Math.round(to * 24); i++) pcm.writeInt16LE(Math.round(Math.sin(i / 12) * 6000), i * 2);
  await new Promise(resolve => setTimeout(resolve, 150));
  return { pcm, marks };
};
