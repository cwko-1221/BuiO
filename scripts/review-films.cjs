'use strict';
// Build only the two public illustrations. Never bake accounts, dates or sessions into an image.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const video = require('../science-inquiry-app/video');
const cache = path.resolve(__dirname, '../tmp/review-films');
async function filmFor(picture, work, i, build = false) {
  const output = path.join(cache, picture + '.mp4'), poster = path.join(cache, picture + '.jpg');
  const meta = path.join(cache, picture + '.json');
  if (!build && fs.existsSync(meta) && fs.existsSync(output) && fs.existsSync(poster)) {
    return { ...JSON.parse(fs.readFileSync(meta,'utf8')), output, poster };
  }
  const source = path.join(work, i + '.mp4');
  execFileSync(video.ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', '-loop', '1', '-i', path.join(__dirname, '../shared/art', picture), '-t', '6',
    '-vf', "scale=1600:-2,crop=960:540:x='(in_w-out_w)*t/6':y='(in_h-out_h)/2',format=yuv420p", '-r', '24', '-c:v', 'libx264', '-preset', 'veryfast', source], { windowsHide: true });
  const folder = fs.mkdtempSync(path.join(work, 'film-')), made = await video.processVideo(source, folder);
  if (build) {
    fs.mkdirSync(cache,{recursive:true});
    fs.copyFileSync(made.output,output);
    fs.copyFileSync(made.poster,poster);
    const {duration,width,height,originalBytes,videoBytes} = made;
    fs.writeFileSync(meta,JSON.stringify({duration,width,height,originalBytes,videoBytes}));
  }
  return made;
}
module.exports = filmFor;
if (require.main === module) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(),'buio-demo-build-'));
  (async () => {
    try {
      for (const [i,picture] of ['science-lab-hero.webp','science-inquiry-hero.webp'].entries()) {
        await filmFor(picture,work,i,true);
      }
    } finally { fs.rmSync(work,{recursive:true,force:true}); }
  })().catch(error=>{ console.error(error); process.exitCode=1; });
}
