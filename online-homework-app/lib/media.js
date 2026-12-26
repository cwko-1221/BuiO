'use strict';
const { spawn } = require('child_process');
const sharp = require('sharp');
const bad = message => { throw Object.assign(new Error(message), { status: 400, expected: true }); };

// JPEG and MP3 are chosen because every iPad at home can show and play them.
async function image(bytes, { side = 1024, quality = 80, turn, enlarge = false } = {}) {
  try {
    return { mime: 'image/jpeg', bytes: await sharp(bytes, { limitInputPixels: 50_000_000 }).rotate(turn).resize(side, side, { fit: 'inside', withoutEnlargement: !enlarge })
      .flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true }).toBuffer() };
  } catch { return bad('不能讀取這張圖片，請改用 JPG 或 PNG。'); }
}
// The server is small, so at most two recordings are converted at a time.
const waiting = [];
let working = 0;
async function audio(bytes, options) {
  if (working >= 2) await new Promise(resolve => waiting.push(resolve)); else working++;
  try { return await convert(bytes, options); } finally { const next = waiting.shift(); if (next) next(); else working--; }
}
function convert(bytes, { seconds = 30, rate = '48k', raw = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || require('ffmpeg-static'), ['-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'pipe', ...(raw ? ['-f', 's16le', '-ar', '24000', '-ac', '1'] : []), '-i', 'pipe:0',
      '-vn', '-t', String(seconds), '-ac', '1', '-ar', '24000', '-b:a', rate, '-f', 'mp3', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const out = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
    child.stdout.on('data', part => out.push(part));
    child.stdin.on('error', () => {});
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0 && Buffer.concat(out).length > 500) resolve({ mime: 'audio/mpeg', bytes: Buffer.concat(out) });
      else reject(Object.assign(new Error('不能讀取這段錄音，請再錄一次。'), { status: 400, expected: true }));
    });
    child.stdin.end(bytes);
  });
}
module.exports = { image, audio };
