import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const [slug, displayName, videoPath, summary, attempt = '1', panelOrder = '0,1,2'] = process.argv.slice(2);
assert(slug && displayName && videoPath && summary, 'Usage: node scripts/build-autobatch-pokemon-review.mjs <slug> <name> <video> <summary> [attempt] [front,back,left panel indices]');
const order = panelOrder.split(',').map(Number);
assert(order.length === 3 && order.every(i => Number.isInteger(i) && i >= 0 && i <= 2) && new Set(order).size === 3, 'panelOrder must be a permutation of 0,1,2');
const source = path.resolve(videoPath);
await fs.access(source);
const root = path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video', `${slug}-attempt-${attempt}`);
await fs.mkdir(root, { recursive: true });
await fs.copyFile(source, path.join(root, 'original.mp4'));
const title = `${displayName} · 四方向同步預覽`;
const metadata = { species: slug, displayName, attempt: Number(attempt), summary, userApproved: false, source: path.basename(source), panelOrder: { front: order[0], back: order[1], left: order[2], right: order[2], rightMirrored: true }, crops: 'fixed equal thirds; fourth direction mirrors left; no per-frame resizing or tracking' };
const html = `<!doctype html>
<html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101b22;color:#eef3ee;font:15px system-ui,"Microsoft JhengHei",sans-serif}header{padding:24px 4vw;background:#1c303a}h1{margin:0 0 10px;font-size:25px}p{line-height:1.65;color:#c2d1d4}main{padding:20px 4vw}section{background:#1b2d36;border:1px solid #415965;border-radius:10px;padding:18px;margin:0 0 18px}h2{font-size:18px;margin:0 0 12px}video{display:block;width:100%;max-width:1000px;background:#b9bec0;border-radius:6px}.views{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.view{background:#c6ced0;color:#263e43;text-align:center;border-radius:7px;overflow:hidden}.view canvas{width:100%;height:auto;aspect-ratio:2/3;display:block}.caption{padding:8px;background:#b8c8c8}.tools{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:12px 0}button,select{font:inherit;background:#294653;color:#fff;border:1px solid #65808b;padding:8px;border-radius:6px}button{cursor:pointer}.note{font-size:13px;color:#adc4c9}#time{font-variant-numeric:tabular-nums}@media(max-width:720px){.views{grid-template-columns:repeat(2,minmax(0,1fr))}h1{font-size:21px}}
</style>
<header><h1>${title}</h1><p>${summary}</p><p class="note">第 ${attempt} 次影片嘗試 · Kling 4.0 Flash · 約 4 秒 · 原片保留。此頁只供驗收，未放入遊戲。</p></header>
<main><section><h2>完整原片</h2><video id="video" src="original.mp4" controls muted playsinline preload="auto"></video><div class="tools"><button id="play">播放</button><button id="previous">上一格</button><button id="next">下一格</button><label>速度 <select id="speed"><option value="1">正常</option><option value="0.5">半速</option><option value="0.25">四分之一</option></select></label><span id="time">0.00 秒</span></div><p class="note">原片同步驅動下方四個固定裁框；畫面不跟腳、不逐格縮放、不補地板或透明去背。</p><a href="original.mp4" download>下載完整原片</a></section>
<section><h2>固定裁框 · 四方向同步預覽</h2><div class="views"></div><p class="note">前／背／左使用同一比例的固定三等分裁框，右向直接鏡像左向。灰背景是原始影片背景，沒有加地面線。</p></section></main>
<script>
const $=s=>document.querySelector(s),v=$('#video'),views=[],fps=24,order=${JSON.stringify(order)};for(const [label,panel,mirror]of [['正面',order[0],false],['背面',order[1],false],['左側',order[2],false],['右側（鏡像）',order[2],true]]){const e=document.createElement('div');e.className='view';const c=document.createElement('canvas');c.width=256;c.height=384;const cap=document.createElement('div');cap.className='caption';cap.textContent=label;e.append(c,cap);$('.views').append(e);views.push({c,panel,mirror})}
function draw(){if(v.readyState>=2){$('#time').textContent=v.currentTime.toFixed(2)+' 秒 / '+Math.floor(v.currentTime*fps+1)+' 格';for(const {c,panel,mirror} of views){const x=c.getContext('2d'),w=v.videoWidth/3,h=v.videoHeight;x.fillStyle='#c6ced0';x.fillRect(0,0,c.width,c.height);x.save();x.translate(c.width/2,c.height);if(mirror)x.scale(-1,1);x.drawImage(v,panel*w,0,w,h,-c.width/2,-c.height,c.width,h);x.restore()}}requestAnimationFrame(draw)}
function step(n){v.pause();v.currentTime=Math.max(0,Math.min(v.duration-.01,(Math.floor(v.currentTime*fps)+n+.05)/fps))}$('#play').onclick=()=>v.paused?v.play():v.pause();$('#previous').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#speed').onchange=e=>v.playbackRate=Number(e.target.value);window.reviewMetadata=${JSON.stringify(metadata)};requestAnimationFrame(draw);
</script></html>`;
await fs.writeFile(path.join(root, 'index.html'), html);
await fs.writeFile(path.join(root, 'review.json'), JSON.stringify(metadata, null, 2));
console.log(JSON.stringify({ url: `http://127.0.0.1:3189/pokemon-video/${slug}-attempt-${attempt}/`, file: path.join(root, 'index.html'), metadata }));
