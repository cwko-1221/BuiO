import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const name='venusaur-nano-kling-batch',taskId='b7803dc0-7574-44a5-b9d0-4564c7e125bc';
const sourceDir='pokemon-rpg-app/art-sources/overhaul/pokemon-video/';
const out='artifacts/pokemon-rpg-art-overhaul/pokemon-video/'+name+'/';
const state=JSON.parse(await fs.readFile(sourceDir+name+'.status.json','utf8')).result;
assert.equal(state.status,'completed','Only process the existing terminal successful task; never submit/retry');
const artifact=state.artifacts?.find(a=>a.type==='video');assert(artifact?.url,'No video artifact');
assert(new URL(artifact.url).protocol==='https:');
await fs.mkdir(out,{recursive:true});
const original=sourceDir+name+'.original.mp4';
try{await fs.access(original);}catch{
 const response=await fetch(artifact.url);assert(response.ok,'Original download HTTP'+response.status);
 const data=Buffer.from(await response.arrayBuffer());assert(data.length>1000,'Empty original');
 await fs.writeFile(original+'.download',data);await fs.rename(original+'.download',original);
}
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8',maxBuffer:8*1024*1024});assert.equal(r.status,0,r.stderr||r.stdout);return r.stdout;};
const probe=JSON.parse(run('ffprobe',['-v','error','-show_streams','-show_format','-of','json',original]));
const stream=probe.streams.find(s=>s.codec_type==='video');assert(stream);
const duration=Number(probe.format.duration),[rateNumerator,rateDenominator]=stream.avg_frame_rate.split('/').map(Number),fps=rateNumerator/rateDenominator;
assert(duration>0&&fps>0&&stream.width>0&&stream.height>0);
await fs.copyFile(original,out+'original.mp4');
const ref=JSON.parse(await fs.readFile(sourceDir+'venusaur-three-view-reference-batch.json','utf8'));
const rootY=ref.rootY/ref.height*stream.height;
// Fixed source-space cuts are placed in the empty gutters between characters,
// not at equal thirds; this preserves the hands on the front/back views.
const boundaries=[0,442,850,stream.width];
const cuts=[];
for(const [direction,panel,mirror]of [['front',0,false],['back',1,false],['left',2,false],['right',2,true]]){
 const x=boundaries[panel],cropWidth=boundaries[panel+1]-x,cx=x+cropWidth/2;
 const filter='crop='+cropWidth+':'+stream.height+':'+x+':0'+(mirror?',hflip':'');
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',original,'-map','0:v:0','-an','-vf',filter,'-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',out+direction+'.mp4']);
 cuts.push({direction,panel,mirror,sourceRect:[x,0,cropWidth,stream.height],sourceRoot:[cx,rootY],output:path.resolve(out+direction+'.mp4')});
}
const bytes=await fs.readFile(original);
const provenance={taskId,project_id:'2utmb56plurk',model:'kling/kling-v4-flash',requestedSeconds:4,artifact,original:path.resolve(original),previewOriginal:path.resolve(out+'original.mp4'),originalSha256:crypto.createHash('sha256').update(bytes).digest('hex'),originalBytes:bytes.length,width:stream.width,height:stream.height,duration,fps,stream,reference:ref,cuts,sourceUnmodified:true,transformPolicy:'Fixed unequal source cuts in gutters x=442,850 and one shared source scale; right mirrors left. No retiming/interpolation/individualframefit/background removal or pose corrections.',userReviewFirst:true,accepted:false,existingProviderTaskCount:1,additionalGenerationTasks:0};
await fs.writeFile(out+'provenance.json',JSON.stringify(provenance,null,2));
await fs.writeFile(sourceDir+name+'.probe.json',JSON.stringify(probe,null,2));
const css=(await fs.readFile('scripts/pokemon-video-review.html','utf8')).match(/<style>([\s\S]*?)<\/style>/)[1];
const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>妙蛙花4秒原片與四方向預覽</title><style>${css}</style>
<header><h1>妙蛙花重做版 · Kling 4.0 Flash 原片</h1><p>已提交的唯一4秒任務。先看完整原片，再看同一影片的固定前／背／左裁框與鏡像右向。全部動作保留供你親自判斷，尚未取代遊戲圖集。</p></header>
<main><section><h2>三視圖參考</h2><img src="reference.jpg" alt="妙蛙花三視圖" style="width:100%;max-width:900px"></section><section><h2>完整原片</h2><video id="video" controls muted playsinline preload="auto"></video><p id="load-status" role="status">正在載入原片，請稍候……</p><div class="tools"><button id="play">播放</button><button id="previous">上一格</button><button id="next">下一格</button><label>速度<select id="speed"><option value="1">正常</option><option value="0.5">半速</option><option value="0.25">四分之一</option></select></label><span id="frame"></span></div><div class="tools"><label>起點<input id="start" type="number" min="0" max="${duration}" step="0.05" value="0">秒</label><button id="set-start">設目前畫面為起點</button><label>終點<input id="end" type="number" min="0.05" max="${duration}" step="0.05" value="${duration}">秒</label><button id="set-end">設目前畫面為終點</button><button id="range">重播這段</button><button id="export">下載所選時段紀錄</button></div><p class="small">可先暫停並逐格選定起點與終點，再重播檢查銜接。原片 ${stream.width}×${stream.height}，${duration.toFixed(3)}秒，${fps.toFixed(3)}fps。<a href="original.mp4" download>下載完整原片</a></p></section>
<section><h2>固定裁框 · 四方向同步預覽</h2><div class="tools"><label>大小<select id="scale"><option value="0.52">放大檢視</option><option value="0.17">接近遊戲大小</option></select></label></div><div class="views"></div><p class="small">依原片人物之間的空隙使用固定裁框，四方向共用倍率；不追蹤、不逐格貼地、不補幀、不改原片速度。保留原片背景；仍待你驗收。</p><p><a href="front.mp4">前向片段</a> · <a href="back.mp4">背向片段</a> · <a href="left.mp4">左向片段</a> · <a href="right.mp4">右向鏡像片段</a></p></section></main>
<script>const metadata=${JSON.stringify({taskId,fps,duration,rootY,boundaries})};const $=s=>document.querySelector(s),v=$('#video'),views=[];let scale=.52,from=0,to=metadata.duration;
// The local review server does not support HTTP Range; a local Blob is seekable.
fetch('original.mp4').then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.blob();}).then(blob=>{v.src=URL.createObjectURL(blob);$('#load-status').textContent='原片已載入，可逐格及選段。';}).catch(()=>{$('#load-status').textContent='原片載入失敗，請重新整理或下載原片。';});
for(const [label,panel,mirror]of[['前',0,false],['背',1,false],['左',2,false],['右（鏡像）',2,true]]){const el=document.createElement('div');el.className='view';const c=document.createElement('canvas');c.width=256;c.height=384;c.setAttribute('aria-label','妙蛙花'+label+'方向');const cap=document.createElement('div');cap.className='caption';cap.textContent=label;el.append(c,cap);$('.views').append(el);views.push({c,panel,mirror});}
function draw(){if(v.readyState>=2){if(!v.paused&&(v.currentTime>=to-.008||v.ended)){v.currentTime=from;v.play().catch(()=>{});}$('#frame').textContent=Math.floor(v.currentTime*metadata.fps+1)+'格 / '+v.currentTime.toFixed(3)+'秒';for(const {c,panel,mirror}of views){const ctx=c.getContext('2d');ctx.fillStyle='#c6ced0';ctx.fillRect(0,0,256,384);const x=metadata.boundaries[panel],w=metadata.boundaries[panel+1]-x,h=v.videoHeight;ctx.save();ctx.translate(128,340);if(mirror)ctx.scale(-1,1);ctx.drawImage(v,x,0,w,h,-w/2*scale,-metadata.rootY*scale,w*scale,h*scale);ctx.restore();}}requestAnimationFrame(draw);}
function step(d){v.pause();v.currentTime=Math.max(0,Math.min(v.duration-.001,(Math.floor(v.currentTime*metadata.fps)+d+.05)/metadata.fps));}
function selection(){const duration=metadata.duration, frame=1/metadata.fps, parsedStart=Number($('#start').value), parsedEnd=Number($('#end').value);from=Math.min(duration-frame,Math.max(0,Number.isFinite(parsedStart)?parsedStart:0));to=Math.min(duration,Math.max(from+frame,Number.isFinite(parsedEnd)?parsedEnd:duration));$('#start').value=from.toFixed(3);$('#end').value=to.toFixed(3);return {startSeconds:from,endSeconds:to};}
$('#play').onclick=()=>v.paused?v.play():v.pause();$('#previous').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#speed').onchange=e=>v.playbackRate=Number(e.target.value);$('#scale').onchange=e=>scale=Number(e.target.value);v.onplay=()=>$('#play').textContent='暫停';v.onpause=()=>$('#play').textContent='播放';$('#set-start').onclick=()=>{$('#start').value=v.currentTime.toFixed(3);};$('#set-end').onclick=()=>{$('#end').value=v.currentTime.toFixed(3);};$('#range').onclick=()=>{selection();v.currentTime=from;v.play().catch(()=>{});};$('#export').onclick=()=>{const selected=selection(),a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({species:'venusaur',taskId:metadata.taskId,...selected,userApproved:false},null,2)],{type:'application/json'}));a.href=url;a.download='venusaur-user-selected-range.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};window.pokemonVideoReview={video:v,views,metadata};requestAnimationFrame(draw);</script></html>`;
await fs.writeFile(out+'index.html',html);
console.log(JSON.stringify({original:path.resolve(original),preview:path.resolve(out+'index.html'),duration,fps,dimensions:[stream.width,stream.height],cuts:cuts.map(c=>c.direction),accepted:false}));



