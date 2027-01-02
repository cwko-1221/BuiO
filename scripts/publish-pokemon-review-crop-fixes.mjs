import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('artifacts/pokemon-rpg-art-overhaul/user-animation-review/pokemon-video');
const pages = [
  ['arcanine-attempt-1','風速狗','第 1 版','前背側步姿可辨，尾巴有擺動。',[0,1,2]],
  ['snorlax-attempt-1','卡比獸','第 1 版','前後腳交替可辨；前背側輪廓各自裁切。',[0,1,2]],
  ['gyarados-attempt-1','暴鯉龍','第 1 版','尾巴和魚鰭有可見擺動。',[0,1,2]],
  ['gardevoir-attempt-1','沙奈朵','第 1 版','手臂與裙襬有小幅變化；步幅較輕。',[0,1,2]],
  ['dragonite-attempt-1','快龍','第 1 版','抽格中的手腳變化少，步姿接近靜止。',[0,1,2]],
  ['mewtwo-attempt-1','超夢','第 1 版','尾巴有細微移動，步幅偏小。',[0,1,2]],
  ['venusaur-nano-kling-batch','妙蛙花','第 1 版','三視角固定；背向步幅比較輕。',[0,1,2]],
  ['charizard-nano-kling-batch','噴火龍','第 1 版','方向與動作供你驗收；正背步幅較輕。',[0,1,2]],
  ['blastoise-autonomous-batch2-v1','水箭龜','第 1 版','與第二版並列供驗收。部分影格角色輪廓相鄰，請同時看原片。',[0,1,2]],
  ['blastoise-retry-autonomous-batch2-v1','水箭龜','第 2 版','三視圖距離較開，手部接觸有所改善。',[0,1,2]],
  ['sylveon-autonomous-batch2-v1','仙子伊布','第 1 版','緞帶、耳朵和步幅供你檢查。',[0,1,2]],
  ['sylveon-retry-autonomous-batch2-v1','仙子伊布','第 2 版','重試版供你檢查步幅與緞帶接觸。',[0,1,2]],
  ['magikarp-autonomous-batch2-v1','鯉魚王','第 1 版','身體與魚鰭有小幅動作。',[0,1,2]],
  ['magikarp-retry-autonomous-batch2-v1','鯉魚王','第 2 版','重試版供你比較身體與魚鰭動作。',[0,1,2]],
  ['meowth-nano-kling-v3','喵喵','v3 修正版','正面、側面、背面按原片實際順序重新對位。',[0,2,1]],
  ['jigglypuff-nano-kling-v3','胖丁','v3 修正版','正面、側面、背面按原片實際順序重新對位。',[0,2,1]],
  ['lucario-attempt-1','路卡利歐','第 1 版','正面與背面的步幅較小；保留原片供比較。',[0,1,2]],
  ['haunter-attempt-1','鬼斯通','第 1 版','三視角同時顯示，但動作幾乎靜止。',[0,1,2]],
  ['lapras-attempt-1','拉普拉斯','已採用的第 1 版','你已確認此版可用。原片視角順序為正面、背面、側面。',[0,1,2]],
];

const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
for (const [slug,name,edition,summary,order] of pages) {
  const dir=path.join(root,slug), index=path.join(dir,'index.html');
  const calibration=JSON.parse(await fs.readFile(path.join(dir,'crop-calibration.json'),'utf8'));
  const segmented=await fs.readFile(path.join(dir,'segmentation-manifest.json'),'utf8').then(JSON.parse).catch(()=>null);
  const original=await fs.readFile(index,'utf8');
  const reviewPath=path.join(dir,'review.json');
  const review=await fs.readFile(reviewPath,'utf8').then(JSON.parse).catch(()=>({species:slug,displayName:name,attempt:edition}));
  let referenceFile='';
  for(const candidate of ['reference.jpg','reference.png','reference.webp']) if(await fs.access(path.join(dir,candidate)).then(()=>true).catch(()=>false)){referenceFile=candidate;break;}
  const showCrops=order!==null;
  const warning=!calibration.valid
    ? '原片有部分影格的角色輪廓相碰；預覽使用固定多邊形分界，請同步核對完整原片。'
    : '';
  const directions=showCrops?[
    {label:'正面',source:order[0],mirror:false},
    {label:'背面',source:order[1],mirror:false},
    {label:'左側',source:order[2],mirror:false},
    {label:'右側（鏡像）',source:order[2],mirror:true},
  ]:[];
  function viewMask(panel) {
    const width=calibration.source.width,height=calibration.source.height;
    let lines=calibration.seamPaths?.map(points=>points.map((x,i)=>[x,Math.round(i*(height-1)/(points.length-1))]));
    if(!lines||lines.length<2){
      const b=calibration.boundaries.map(x=>Math.round(x*width/320));
      lines=[0,1].map(i=>[[b[i],0],[b[i],height-1]]);
    }
    if(panel===0)return [[0,0],...lines[0],[0,height-1]];
    if(panel===1)return [...lines[0],...[...lines[1]].reverse()];
    return [lines[1][0],[width-1,0],[width-1,height-1],...([...lines[1]].reverse())];
  }
  if(slug==='meowth-nano-kling-v3'){
    const highResolution=JSON.parse(await fs.readFile(path.resolve('artifacts/pokemon-rpg-art-overhaul/meowth-frame-analysis/seam.json'),'utf8'));
    calibration.seamPaths[1]=highResolution.seam;
    calibration.manualSeam={method:'source-resolution seam traced across all source frames',frames:highResolution.frames,foregroundSamples:highResolution.touched};
    await fs.writeFile(path.join(dir,'crop-calibration.json'),JSON.stringify(calibration,null,2));
  }
  if(showCrops)for(const d of directions)d.clipPolygons=[viewMask(d.source)];
  const metadata={...review,species:slug,displayName:name,edition,panelOrder:order?{front:order[0],back:order[1],left:order[2],right:order[2],rightMirrored:true}:null,crops:showCrops?'按所有原片影格的空隙建立固定多邊形視角遮罩並透明去背；四方向共用倍率與腳底基準，右向鏡像左向，不逐幀追蹤或縮放。':'來源視角隨時間切換，不提供三視角裁框。',cropCalibration:'crop-calibration.json',userApproved:['lapras-attempt-1','lucario-attempt-1','haunter-attempt-1'].includes(slug)};
  const referenceSection=referenceFile?`<section><h2>三視圖參考</h2><img class="reference" src="${referenceFile}" alt="${esc(name)} 三視圖參考"></section>`:'';
  const cropSection=showCrops
  ? `<section><h2>固定視角遮罩 · 四方向遊戲場景預覽</h2><div class="tools"><label>預覽底圖 <select id="preview-bg"><option value="game-map">遊戲草地（預設）</option><option value="#f7f4ec">純色暖白</option><option value="#101b22">純色深藍黑</option><option value="#684078">純色紫色</option></select></label><span class="note">預設直接透出遊戲地圖；純色只作邊緣診斷，不會合併進角色圖。</span></div><div class="views"></div>${warning?`<p class="warning">${esc(warning)}</p>`:''}<p class="note">四方向共用倍率和腳底基準，右向鏡像左向。完整原片保留於上方供逐格核對。</p></section>`
    : `<section><h2>裁框檢查</h2><p class="warning">${esc(warning)}</p></section>`;
  const html=`<!doctype html>
<html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(name)} · ${esc(edition)}行走影片驗收</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101b22;color:#eef3ee;font:15px system-ui,"Microsoft JhengHei",sans-serif}header{padding:24px max(18px,4vw);background:linear-gradient(135deg,#1c303a,#203d42);border-bottom:1px solid #45616a}h1{margin:0 0 9px;font-size:25px}p{line-height:1.65;color:#c2d1d4}main{padding:20px max(16px,4vw);max-width:1280px;margin:auto}section{background:#1b2d36;border:1px solid #415965;border-radius:10px;padding:18px;margin:0 0 18px}h2{font-size:18px;margin:0 0 12px}video{display:block;width:100%;max-width:1050px;background:#c6ced0;border-radius:6px}.reference{display:block;width:100%;max-width:900px;border-radius:7px}.views{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.view{background:#82936a url('../review-ground-backdrop.webp') center/cover no-repeat;color:#e6ecec;text-align:center;border-radius:7px;overflow:hidden}.view canvas{width:100%;height:auto;aspect-ratio:2/3;display:block;background:transparent}.caption{padding:8px;background:#243b43}.tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0}.tools button,.tools select{font:inherit;background:#294653;color:#fff;border:1px solid #65808b;padding:8px;border-radius:6px;cursor:pointer}.note{font-size:13px;color:#adc4c9}.warning{padding:10px 12px;border-radius:6px;background:#473a2d;border:1px solid #8d7042;color:#ffe2ad}a{color:#f2d596;font-weight:650}#time{font-variant-numeric:tabular-nums}@media(max-width:720px){.views{grid-template-columns:repeat(2,minmax(0,1fr))}h1{font-size:21px}}
</style>
<header><h1>${esc(name)} · ${esc(edition)}行走影片</h1><p>${esc(summary)}</p><p class="note">原始生成影片完整保留，只調整驗收頁的固定裁框和方向標籤；沒有重新生成影片。</p><a href="/pokemon-acceptance/">返回寶可夢驗收總覽</a></header>
<main>${referenceSection}<section><h2>完整原片</h2><video id="video" controls muted playsinline preload="metadata"></video><div class="tools"><button id="play">播放／暫停</button><button id="previous">上一格</button><button id="next">下一格</button><label>速度 <select id="speed"><option value="1">正常</option><option value="0.5">半速</option><option value="0.25">四分之一</option></select></label><span id="time">0.00 秒</span></div><p id="load-status" class="note">正在載入原片……</p><a href="original.mp4" download>下載完整原片</a></section>${cropSection}</main>
<script>
const metadata=${JSON.stringify(metadata)},calibration=${JSON.stringify(calibration)},directions=${JSON.stringify(directions)},fps=calibration.source.fps||24;
const $=s=>document.querySelector(s),v=$('#video');let objectUrl=null,animating=false,preparedFrame=-1,renderedFrame=-1,removedFragments=0;
const segmentedConfig=${JSON.stringify(segmented)};let segmentedImage=null;
const segmentedReady=segmentedConfig?new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{segmentedImage=img;resolve();};img.onerror=()=>reject(Error('Processed sprite atlas could not load'));img.src=segmentedConfig.file;}):Promise.resolve();
const cutout=document.createElement('canvas'),cutoutCtx=cutout.getContext('2d',{willReadFrequently:true});
const sourceProbe=document.createElement('canvas');sourceProbe.width=1;sourceProbe.height=1;const sourceProbeCtx=sourceProbe.getContext('2d',{willReadFrequently:true});
const speckCanvas=document.createElement('canvas');speckCanvas.width=128;speckCanvas.height=192;const speckCtx=speckCanvas.getContext('2d',{willReadFrequently:true});
const views=[];for(const d of directions){const card=document.createElement('div');card.className='view';const c=document.createElement('canvas');c.width=256;c.height=384;c.setAttribute('aria-label',metadata.displayName+d.label);const cap=document.createElement('div');cap.className='caption';cap.textContent=d.label;card.append(c,cap);$('.views').append(card);views.push({c,d});}
function prepareCutout(){
  if(v.readyState<2)return false;
  const frame=Math.min(calibration.source.expectedFrames-1,Math.floor(v.currentTime*fps));if(frame===preparedFrame)return true;
  if(segmentedImage){
    const s=segmentedConfig;cutout.width=v.videoWidth;cutout.height=v.videoHeight;cutoutCtx.drawImage(segmentedImage,(frame%s.columns)*s.cellWidth,Math.floor(frame/s.columns)*s.cellHeight,s.cellWidth,s.cellHeight,0,0,cutout.width,cutout.height);
    if(metadata.species==='gyarados-attempt-1'){
      window.pokemonMatteProbe={frame,points:(s.regressionFrames?.[frame]?.probes||[]).map(p=>({...p,sourceIsGray:p.sourceIsBackgroundCore,alpha:cutoutCtx.getImageData(p.x,p.y,1,1).data[3]}))};
    }
    window.pokemonPocketAudit={frame,status:'semantic',seedAlpha:metadata.species==='arcanine-attempt-1'?cutoutCtx.getImageData(1034,340,1,1).data[3]:null};preparedFrame=frame;return true;
  }
  cutout.width=v.videoWidth;cutout.height=v.videoHeight;cutoutCtx.drawImage(v,0,0);
  const image=cutoutCtx.getImageData(0,0,cutout.width,cutout.height),p=image.data,w=cutout.width,h=cutout.height,n=w*h;
  const corners=[[2,2],[w-3,2],[2,h-3],[w-3,h-3]].map(([x,y])=>{const i=(y*w+x)*4;return[p[i],p[i+1],p[i+2]];});
  const bg=[0,1,2].map(k=>corners.reduce((sum,c)=>sum+c[k],0)/corners.length),candidate=new Uint8Array(n),queue=new Uint32Array(n);
  for(let i=0;i<n;i++){const q=i*4,r=p[q],g=p[q+1],b=p[q+2],dr=r-bg[0],dg=g-bg[1],db=b-bg[2],chroma=Math.max(r,g,b)-Math.min(r,g,b);if(dr*dr+dg*dg+db*db<48*48&&chroma<45)candidate[i]=1;}
  let head=0,tail=0;const add=i=>{if(candidate[i]===1){candidate[i]=2;queue[tail++]=i;}};
  for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=1;y<h-1;y++){add(y*w);add(y*w+w-1);}
  while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;for(let dy=-1;dy<=1;dy++){const ny=y+dy;if(ny<0||ny>=h)continue;for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx;if(nx>=0&&nx<w)add(ny*w+nx);}}}
  let pocketStatus='not-configured';
  if(metadata.species==='arcanine-attempt-1'&&w===1284&&h===716){
    const seed=340*w+1034;
    if(candidate[seed]===2)pocketStatus='exterior';
    else {
      const seen=new Uint8Array(n),region=new Uint32Array(n);let a=0,b=0,x1=w,y1=h,x2=0,y2=0;
      const nearGray=i=>{const q=i*4,r=p[q],g=p[q+1],bl=p[q+2];return Math.max(r,g,bl)-Math.min(r,g,bl)<18&&Math.hypot(r-bg[0],g-bg[1],bl-bg[2])<32;};
      if(nearGray(seed)){seen[seed]=1;region[b++]=seed;}
      while(a<b){const i=region[a++],x=i%w,y=(i/w)|0;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);for(const j of [x>0?i-1:-1,x+1<w?i+1:-1,y>0?i-w:-1,y+1<h?i+w:-1])if(j>=0&&!seen[j]){seen[j]=1;if(nearGray(j))region[b++]=j;}}
      if(b>=50&&b<5000&&x1>=970&&x2<=1090&&y1>=270&&y2<=390){for(let i=0;i<b;i++)candidate[region[i]]=2;pocketStatus='interior';}else pocketStatus='unresolved';
    }
  }
  const bgMask=candidate;
  function findForeground(x,y,exclude){
    for(let radius=1;radius<=3;radius++){
      let best=-1,bestContrast=22*22;
      for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
        if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;
        const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;
        const j=ny*w+nx;if(j===exclude||bgMask[j]===2)continue;
        const q=j*4,dr=p[q]-bg[0],dg=p[q+1]-bg[1],db=p[q+2]-bg[2],contrast=dr*dr+dg*dg+db*db;
        if(contrast>bestContrast){best=j;bestContrast=contrast;}
      }
      if(best>=0)return best;
    }
    return -1;
  }
  function unmatte(i,fg){
    const q=i*4,f=fg*4,vr=p[f]-bg[0],vg=p[f+1]-bg[1],vb=p[f+2]-bg[2],den=vr*vr+vg*vg+vb*vb;
    if(den<22*22){p[q+3]=0;return;}
    const ur=p[q]-bg[0],ug=p[q+1]-bg[1],ub=p[q+2]-bg[2],alpha=Math.max(0,Math.min(1,(ur*vr+ug*vg+ub*vb)/den));
    if(alpha<.035){p[q+3]=0;return;}
    p[q]=Math.max(0,Math.min(255,Math.round((p[q]-bg[0]*(1-alpha))/alpha)));
    p[q+1]=Math.max(0,Math.min(255,Math.round((p[q+1]-bg[1]*(1-alpha))/alpha)));
    p[q+2]=Math.max(0,Math.min(255,Math.round((p[q+2]-bg[2]*(1-alpha))/alpha)));
    p[q+3]=Math.round(p[q+3]*alpha);
  }
  const bgEdges=[],fgEdges=[],bgEdgeMark=new Uint8Array(n),fgEdgeMark=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const q=i*4;
    if(bgMask[i]===2){p[q+3]=0;continue;}
    const x=i%w,y=(i/w)|0;
    for(let dy=-1;dy<=1;dy++){const ny=y+dy;if(ny<0||ny>=h)continue;for(let dx=-1;dx<=1;dx++){const nx=x+dx;if(nx<0||nx>=w||bgMask[ny*w+nx]!==2)continue;const j=ny*w+nx;if(!bgEdgeMark[j]){bgEdgeMark[j]=1;bgEdges.push(j);}if(!fgEdgeMark[i]){fgEdgeMark[i]=1;fgEdges.push(i);}}}
  }
  for(const i of bgEdges){const x=i%w,y=(i/w)|0,fg=findForeground(x,y,i);if(fg<0)p[i*4+3]=0;else unmatte(i,fg);}
  for(const i of fgEdges){const q=i*4,dr=p[q]-bg[0],dg=p[q+1]-bg[1],db=p[q+2]-bg[2];if(dr*dr+dg*dg+db*db<100*100){const fg=findForeground(i%w,(i/w)|0,i);if(fg>=0)unmatte(i,fg);}}
  cutoutCtx.putImageData(image,0,0);window.pokemonPocketAudit={frame,status:pocketStatus,seedAlpha:metadata.species==='arcanine-attempt-1'?p[(340*w+1034)*4+3]:null};preparedFrame=frame;return true;
}
function draw(){
  if(!prepareCutout())return;
  const frame=Math.min(calibration.source.expectedFrames-1,Math.floor(v.currentTime*fps));
  $('#time').textContent=v.currentTime.toFixed(2)+' 秒 / '+(frame+1)+' 格';if(frame===renderedFrame)return;
  for(const {c,d} of views){
    const view=calibration.views[d.source],ctx=c.getContext('2d'),x=view.crop.x,w=view.crop.width,s=calibration.sharedScale,dw=w*s,dh=calibration.source.height*s,dx=(c.width-dw)/2,dy=c.height-dh;
    ctx.clearRect(0,0,c.width,c.height);ctx.save();if(d.mirror){ctx.translate(c.width,0);ctx.scale(-1,1);}ctx.beginPath();
    if(d.clipPolygons){for(const poly of d.clipPolygons){ctx.moveTo(dx+(poly[0][0]-x)*s,dy+poly[0][1]*s);for(let i=1;i<poly.length;i++)ctx.lineTo(dx+(poly[i][0]-x)*s,dy+poly[i][1]*s);ctx.closePath();}}
    else ctx.rect(dx,0,dw,c.height);
    ctx.clip();
    ctx.drawImage(cutout,dx-x*s,dy,calibration.source.width*s,dh);ctx.restore();
    removedFragments+=cleanDetachedFragments(c);
  }
  renderedFrame=frame;window.pokemonRenderedFrame=renderedFrame;window.pokemonDetachedFragmentsRemoved=removedFragments;
}
function cleanDetachedFragments(canvas){
  const ctx=canvas.getContext('2d'),w=speckCanvas.width,h=speckCanvas.height;speckCtx.clearRect(0,0,w,h);speckCtx.drawImage(canvas,0,0,w,h);
  const p=speckCtx.getImageData(0,0,w,h).data,n=w*h,labels=new Int32Array(n),queue=new Int32Array(n),components=[];let id=0;
  for(let start=0;start<n;start++)if(p[start*4+3]>20&&!labels[start]){
    id++;let head=0,tail=0,x1=w,y1=h,x2=-1,y2=-1;queue[tail++]=start;labels[start]=id;
    while(head<tail){const i=queue[head++],x=i%w,y=(i/w)|0;x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y);for(let dy=-1;dy<=1;dy++){const ny=y+dy;if(ny<0||ny>=h)continue;for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx;if(nx<0||nx>=w)continue;const j=ny*w+nx;if(p[j*4+3]>20&&!labels[j]){labels[j]=id;queue[tail++]=j;}}}}
    components.push({id,size:tail,x1,y1,x2,y2});
  }
  if(components.length<2)return 0;
  const main=components.reduce((a,b)=>b.size>a.size?b:a),remove=new Set();
  for(const c of components){if(c===main||c.size>=main.size*.01)continue;const dx=Math.max(0,main.x1-c.x2-1,c.x1-main.x2-1),dy=Math.max(0,main.y1-c.y2-1,c.y1-main.y2-1);if(Math.hypot(dx,dy)>2)remove.add(c.id);}
  if(!remove.size)return 0;
  const image=ctx.getImageData(0,0,canvas.width,canvas.height),out=image.data,scaleX=canvas.width/w,scaleY=canvas.height/h;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(remove.has(labels[y*w+x]))for(let yy=Math.floor(y*scaleY);yy<Math.ceil((y+1)*scaleY);yy++)for(let xx=Math.floor(x*scaleX);xx<Math.ceil((x+1)*scaleX);xx++)out[(yy*canvas.width+xx)*4+3]=0;
  ctx.putImageData(image,0,0);return remove.size;
}
function animate(){draw();if(!v.paused&&!v.ended)requestAnimationFrame(animate);else animating=false;}
function drawDecodedFrame(){if(typeof v.requestVideoFrameCallback==='function')v.requestVideoFrameCallback(()=>draw());else setTimeout(draw,250);}
v.addEventListener('loadedmetadata',draw);v.addEventListener('loadeddata',drawDecodedFrame);v.addEventListener('seeked',drawDecodedFrame);v.addEventListener('timeupdate',draw);v.addEventListener('play',()=>{if(!animating){animating=true;requestAnimationFrame(animate);}});
segmentedReady.then(()=>fetch('original.mp4')).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.blob()}).then(b=>{objectUrl=URL.createObjectURL(b);v.src=objectUrl;v.load();$('#load-status').textContent='原片已載入，可播放及逐格檢視。';drawDecodedFrame();setTimeout(draw,750);}).catch(()=>$('#load-status').textContent='原片或透明圖集載入失敗，請重新整理。');
function step(delta){if(!Number.isFinite(v.duration))return;v.pause();v.currentTime=Math.max(0,Math.min(v.duration-.001,(Math.min(calibration.source.expectedFrames-1,Math.floor(v.currentTime*fps))+delta+.05)/fps));}
$('#play').onclick=()=>v.paused?v.play():v.pause();$('#previous').onclick=()=>step(-1);$('#next').onclick=()=>step(1);$('#speed').onchange=e=>v.playbackRate=Number(e.target.value);window.reviewMetadata=metadata;window.pokemonVideoCropCalibration=calibration;window.addEventListener('beforeunload',()=>objectUrl&&URL.revokeObjectURL(objectUrl));draw();
function setPreviewBackground(value){for(const e of document.querySelectorAll('.view')){if(value==='game-map'){e.style.backgroundImage='url("../review-ground-backdrop.webp")';e.style.backgroundSize='cover';e.style.backgroundPosition='center';e.style.backgroundRepeat='no-repeat';e.style.backgroundColor='#82936a';}else{e.style.backgroundImage='none';e.style.backgroundColor=value;}}}
const previewBg=$('#preview-bg');if(previewBg){if(new URLSearchParams(location.search).get('bg')==='purple')previewBg.value='#684078';previewBg.onchange=()=>setPreviewBackground(previewBg.value);setPreviewBackground(previewBg.value);}
</script></html>`;
  const backup=path.join(dir,'index-before-crop-fix.html');
  if(!await fs.access(backup).then(()=>true).catch(()=>false)) await fs.copyFile(index,backup);
  await fs.writeFile(index,html);
  await fs.writeFile(path.join(dir,'crop-review.json'),JSON.stringify({metadata,calibrationValid:calibration.valid,reasons:calibration.reasons,views:calibration.views},null,2));
  if(await fs.access(reviewPath).then(()=>true).catch(()=>false)) await fs.writeFile(reviewPath,JSON.stringify(metadata,null,2));
  console.log(`${slug}: ${showCrops?'fixed crops':'source only'}${warning?' (warning)':''}`);
}
