'use strict';

// Reads a teacher's Word, PowerPoint, Excel or PDF file into words, in a process that lives for
// that one file (read.mjs, packed into dist). It can read its own folder only, is given no keys and
// no database, and is ended when it takes too long. One file at a time, for the server's memory.
const { fork } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { fail } = require('../../shared/workers-ai');
const { able } = require('./host');

const DIST = path.join(__dirname, 'dist'), SECONDS = 40, LINE = 6;
const PROBLEMS = {
  LOCKED: '這個檔案設有密碼，未能讀取。請移除密碼後再試。',
  OLD: '這是舊版格式（.doc、.xls 或 .ppt）。請在 Office 另存為 .docx、.xlsx 或 .pptx。',
  KIND: '只可讀取 Word、PDF、Excel 和 PowerPoint 檔案。',
  SCANNED: '這個檔案是掃描圖片，沒有可讀取的文字。請改用圖片加入。',
  EMPTY: '檔案內沒有文字。',
  TOO_LONG: '檔案內容太多，未能讀取。請只保留需要的部分再試。',
  BROKEN: '未能讀取這個檔案，它可能已損壞。',
};
function one(bytes) {
  return new Promise((resolve, reject) => {
    const child = fork(path.join(DIST, 'read.mjs'), [], { cwd: DIST, serialization: 'advanced', stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      execArgv: ['--permission', `--allow-fs-read=${DIST}`, '--disable-warning=SecurityWarning', '--max-old-space-size=224', '--max-semi-space-size=4'],
      env: { NODE_ENV: 'production', ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}) } });
    try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed here */ }
    let answer = null, slow = false;
    const clock = setTimeout(() => { slow = true; child.kill('SIGKILL'); }, SECONDS * 1000);
    child.on('message', message => { answer = message; });
    child.on('error', () => {});
    // The next file waits until this one's memory is given back. Ending early is mostly running out of memory.
    child.once('close', () => { clearTimeout(clock); if (answer) resolve(answer); else resolve({ error: 'TOO_LONG', why: slow ? 'too slow' : 'ended early' }); });
    child.send(bytes, error => { if (error) { child.kill(); reject(error); } });
  });
}
let line = Promise.resolve(), waiting = 0;
/** { kind, count, pictures, bare, cut, text }; refuses with words for the teacher. */
async function read(bytes) {
  if (waiting >= LINE) fail('現在有很多檔案正在讀取，請稍後再試。', 503, 'PAPER_BUSY');
  waiting++;
  const mine = line.then(() => one(bytes));
  line = mine.catch(() => {});
  try {
    const { value, error, why } = await mine;
    if (value) return value;
    console.log('[ai-chat] file not read', JSON.stringify({ error, why, size: bytes.length }));
    return fail(PROBLEMS[error] || PROBLEMS.BROKEN, 400, `PAPER_${PROBLEMS[error] ? error : 'BROKEN'}`);
  } finally { waiting--; }
}
module.exports = { read, able };
