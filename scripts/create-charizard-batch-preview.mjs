import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root='artifacts/pokemon-rpg-art-overhaul/pokemon-video/charizard-nano-kling-batch';
const dest='artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video/charizard-nano-kling-batch';
const seam=JSON.parse(await fs.readFile(`${root}/seams.json`,'utf8'));
assert.equal(seam.frames,97);assert.equal(seam.paths[1].length,716);
await fs.mkdir(root,{recursive:true});await fs.mkdir(dest,{recursive:true});
const original='pokemon-rpg-app/art-sources/overhaul/pokemon-video/charizard-nano-kling-batch.original.mp4';
const reference='pokemon-rpg-app/art-sources/overhaul/pokemon-video/charizard-nano-batch-reference-v2.jpg';
const html=`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>噴火龍行走預覽</title>
<style>body{margin:0;background:#102932;color:#ecf3e7;font:16px/1.5 system-ui,sans-serif}main{max-width:1250px;margin:auto;padding:25px}section{background:#1a3740;padding:18px;margin:18px 0;border-radius:8px}h1{color:#f2d394}p{color:#d3e2dc}img,video{max-width:100%;width:960px}a{color:#f4d591}button,select,input{font:inherit;margin:5px;padding:8px}.views{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.view{text-align:center;background:#a2a19e;color:#143039;border-radius:6px;overflow:hidden}canvas{width:100%;display:block}.label{background:#c1cfcb}@media(max-width:700px){.views{grid-template-columns:repeat(2,1fr)}}</style></head>
<body><main><h1>噴火龍 · 三視圖與行走預覽</h1><p>正面、正背及左側三視圖由 Nano Banana 製作，影片由 Kling 4.0 Flash 製作，尚待你驗收。翼尖距相鄰角色很近，四方向預覽按原片中間隙使用固定折線分離；請參考完整原片。</p>
<section><h2>三視圖參考</h2><img src="reference.jpg" alt="噴火龍正面、背面與側面參考圖"></section>
<section><h2>完整四秒原片</h2><video id="video" controls muted playsinline preload="auto"></video><p id="load" role="status">正在載入原片…</p><button id="play">播放</button><button id="prev">上一格</button><button id="next">下一格</button><label>速度 <select id="speed"><option value="1">正常</option><option value=".5">半速</option><option value=".25">四分之一</option></select></label> <span id="frame"></span><p><a href="original.mp4" download>下載完整原片</a></p></section>
<section><h2>固定分離 · 四方向同步預覽</h2><div class="views"></div><p>共用固定倍率，右方向鏡像左方向；沒有逐格縮放、移位或改變步姿。三視圖各自的動作及方向需由你判斷。</p></section></main>
<script>const seam=${JSON.stringify(seam.paths[1])};const v=document.querySelector('#video'),views=[];let speed=1;
fetch('original.mp4').then(r=>{if(!r.ok)throw Error(r.status);return r.blob()}).then(b=>{v.src=URL.createObjectURL(b);document.querySelector('#load').textContent='原片已載入。'}).catch(()=>document.querySelector('#load').textContent='影片載入失敗。');
for(const [name,side,flip] of [['前',0,false],['背',1,false],['左',2,false],['右（鏡像）',2,true]]){const d=document.createElement('div'),c=document.createElement('canvas'),l=document.createElement('div');d.className='view';c.width=256;c.height=384;c.setAttribute('aria-label',name);l.className='label';l.textContent=name;d.append(c,l);document.querySelector('.views').append(d);views.push({c,side,flip});}
function clip(ctx,side){ctx.beginPath();if(side===0){ctx.rect(0,0,462,716);}else if(side===1){ctx.moveTo(462,0);ctx.lineTo(seam[0],0);for(let y=1;y<716;y++)ctx.lineTo(seam[y],y);ctx.lineTo(462,716);ctx.closePath();}else{ctx.moveTo(seam[0],0);ctx.lineTo(1284,0);ctx.lineTo(1284,716);for(let y=715;y>=0;y--)ctx.lineTo(seam[y],y);ctx.closePath();}ctx.clip();}
function draw(){if(v.readyState>=2){document.querySelector('#frame').textContent=(Math.floor(v.currentTime*24)+1)+' 格 / '+v.currentTime.toFixed(2)+' 秒';for(const {c,side,flip} of views){const x=c.getContext('2d');x.fillStyle='#979694';x.fillRect(0,0,256,384);x.save();x.translate(128,340);if(flip)x.scale(-1,1);x.scale(.48,.48);x.translate(-[231,670,1070][side],-600);clip(x,side);x.drawImage(v,0,0);x.restore();}}requestAnimationFrame(draw)}
document.querySelector('#play').onclick=()=>v.paused?v.play():v.pause();v.onplay=()=>document.querySelector('#play').textContent='暫停';v.onpause=()=>document.querySelector('#play').textContent='播放';
for(const [id,d] of [['prev',-1],['next',1]])document.querySelector('#'+id).onclick=()=>{v.pause();v.currentTime=Math.max(0,Math.min(v.duration-.001,(Math.floor(v.currentTime*24)+d+.05)/24))};document.querySelector('#speed').onchange=e=>v.playbackRate=+e.target.value;
window.charizardReview={video:v,views,seam};requestAnimationFrame(draw);</script></body></html>`;
for(const where of [root,dest]){await fs.writeFile(path.join(where,'index.html'),html);await fs.copyFile(original,path.join(where,'original.mp4'));await fs.copyFile(reference,path.join(where,'reference.jpg'));}
console.log(JSON.stringify({url:'http://127.0.0.1:3189/pokemon-video/charizard-nano-kling-batch/',frames:seam.frames,seams:'[462, varying 867–885]',approved:false}));
