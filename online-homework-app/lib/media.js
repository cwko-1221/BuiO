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
/** The first `count` panels of a sheet drawn in rows, without the white lines between them. */
async function panels(bytes, columns, rows, count, side = 640) {
  const sheet = await sharp(bytes, { limitInputPixels: 50_000_000 }).flatten({ background: '#ffffff' }).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height, channels } = sheet.info;
  const w = Math.floor(width / columns), h = Math.floor(height / rows), cut = [];
  // White lines are never at the same place, so each side moves in until most of it is drawn on.
  const plain = (x, y) => { const at = (y * width + x) * channels; return Math.min(sheet.data[at], sheet.data[at + 1], sheet.data[at + 2]) > 236; };
  for (let n = 0; n < count; n++) {
    const x0 = n % columns * w, y0 = Math.floor(n / columns) * h;
    const inset = (length, across, at) => {
      let last = 0;
      for (let depth = 0; depth < length * 0.11; depth++) {
        let white = 0, seen = 0;
        for (let i = Math.floor(across * 0.15); i < across * 0.85; i += 4) { seen++; if (plain(...at(depth, i))) white++; }
        if (white > seen * 0.8) last = depth + 1;
      }
      return last;
    };
    // A line of a few pixels further in also takes off soft and rounded edges.
    const rim = Math.round(Math.min(w, h) * 0.02);
    const left = inset(w, h, (d, i) => [x0 + d, y0 + i]) + rim, right = inset(w, h, (d, i) => [x0 + w - 1 - d, y0 + i]) + rim;
    const top = inset(h, w, (d, i) => [x0 + i, y0 + d]) + rim, bottom = inset(h, w, (d, i) => [x0 + i, y0 + h - 1 - d]) + rim;
    const size = Math.min(w - left - right, h - top - bottom);
    const box = { left: x0 + left + Math.floor((w - left - right - size) / 2), top: y0 + top + Math.floor((h - top - bottom - size) / 2), width: size, height: size };
    cut.push(await sharp(sheet.data, { raw: { width, height, channels } }).extract(box).resize(side, side).jpeg({ quality: 82, mozjpeg: true }).toBuffer());
  }
  return cut;
}
// The server is small, so at most two recordings are converted at a time.
const waiting = [];
let working = 0;
async function audio(bytes, options) {
  if (working >= 2) await new Promise(resolve => waiting.push(resolve)); else working++;
  try { return await convert(bytes, options); } finally { const next = waiting.shift(); if (next) next(); else working--; }
}
function convert(bytes, { seconds = 30, rate = '48k', raw = false, plain = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.FFMPEG_PATH || require('ffmpeg-static'), ['-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'pipe', ...(raw ? ['-f', 's16le', '-ar', '24000', '-ac', '1'] : []), '-i', 'pipe:0',
      '-vn', '-t', String(seconds), '-ac', '1', ...(plain ? ['-ar', '16000', '-c:a', 'pcm_s16le', '-f', 's16le'] : ['-ar', '24000', '-b:a', rate, '-f', 'mp3']), 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    const out = [];
    const timer = setTimeout(() => child.kill('SIGKILL'), 20000);
    child.stdout.on('data', part => out.push(part));
    child.stdin.on('error', () => {});
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0 && Buffer.concat(out).length > 500) resolve({ mime: plain ? 'audio/pcm' : 'audio/mpeg', bytes: Buffer.concat(out) });
      else reject(Object.assign(new Error('不能讀取這段錄音，請再錄一次。'), { status: 400, expected: true }));
    });
    child.stdin.end(bytes);
  });
}
// Sound for the pronunciation check: a 16 kHz WAV. ffmpeg cannot write the length into
// a header it has already sent, so the header is made here.
async function wav(bytes, seconds) {
  const { bytes: pcm } = await audio(bytes, { seconds, plain: true });
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(16000, 24); head.writeUInt32LE(32000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}
module.exports = { image, panels, audio, wav };
