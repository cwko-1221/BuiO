/** Review-only atlas from user-supplied sheets. Never registers or approves artwork. */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'pet-app/art-source/football-characters-v1/argentina-10-user-v1');
const out = path.join(root, 'artifacts/football-characters-v1/argentina-10-user-v1');
const names = ['front-walk', 'right-walk', 'back-walk', 'front-idle', 'specials'];
const CELL = 512;
const png = (data, width, height) => sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
const empty = (width, height) => sharp({ create: { width, height, channels: 4, background: '#00000000' } });
const median = (v) => [...v].sort((a,b)=>a-b)[Math.floor(v.length/2)];
await fs.mkdir(source, { recursive: true });
await fs.mkdir(path.join(out, 'frames'), { recursive: true });

async function isolate(file, expected) {
  const meta = await sharp(file).metadata();
  const { data, info: { width: w, height: h } } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = w*h, queue = new Int32Array(n);
  let removed = 0;
  if (!meta.hasAlpha) {
    // Only edge-connected pale neutral background. Dark outlines protect white kit regions.
    const seen = new Uint8Array(n); let head=0,tail=0;
    const add = (p) => {
      if(seen[p]) return;
      const i=p*4,r=data[i],g=data[i+1],b=data[i+2];
      if(Math.min(r,g,b)<170 || Math.max(r,g,b)-Math.min(r,g,b)>30) return;
      seen[p]=1; queue[tail++]=p;
    };
    for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}
    for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
    while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);if(x)add(p-1);if(x<w-1)add(p+1);if(y)add(p-w);if(y<h-1)add(p+w);}
    assert(tail>n*.3,'Background isolation failed');
    for(let p=0;p<n;p++)if(seen[p])data[p*4+3]=0;
    removed=tail;
  }
  const labels = new Int32Array(n).fill(-1), parts=[];
  for(let start=0;start<n;start++) {
    if(labels[start]>=0 || data[start*4+3]<=8)continue;
    const id=parts.length;let head=0,tail=0,l=w,t=h,r=-1,b=-1;
    labels[start]=id;queue[tail++]=start;
    while(head<tail){
      const p=queue[head++],x=p%w,y=Math.floor(p/w);l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
      for(const q of [x?p-1:-1,x<w-1?p+1:-1,y?p-w:-1,y<h-1?p+w:-1]){
        if(q<0||labels[q]>=0||data[q*4+3]<=8)continue;labels[q]=id;queue[tail++]=q;
      }
    }
    parts.push({id,count:tail,left:l,top:t,width:r-l+1,height:b-t+1});
  }
  const core=parts.filter(p=>p.count>n*.008);
  assert.equal(core.length,expected,`${path.basename(file)} intended pose count`);
  core.sort((a,b)=>expected===5?a.left-b.left:Math.floor((a.top+a.height/2)/(h/2))-Math.floor((b.top+b.height/2)/(h/2))||a.left-b.left);
  const frames=[];
  for(const p of core){
    const pixels=Buffer.alloc(p.width*p.height*4);let sx=0,weight=0;
    for(let y=0;y<p.height;y++)for(let x=0;x<p.width;x++){
      const src=(y+p.top)*w+x+p.left,dst=(y*p.width+x)*4;
      if(labels[src]!==p.id)continue;
      data.copy(pixels,dst,src*4,src*4+4);
      if(y<p.height*.38){const a=data[src*4+3];sx+=x*a;weight+=a;}
    }
    frames.push({...p,buffer:await png(pixels,p.width,p.height),headX:sx/weight});
  }
  return {frames,meta:{width:w,height:h,originalAlpha:meta.hasAlpha,edgeBackgroundPixelsRemoved:removed,smallComponentsRemoved:parts.length-core.length}};
}

const groups=[];
for(const name of names){
  const file=path.join(source,`argentina-10-${name}-raw.png`);
  // Retained copies are the rebuild source; Downloads is only used on first import.
  try{await fs.access(file);}catch{await fs.copyFile(path.join(process.env.USERPROFILE,'Downloads',path.basename(file)),file);}
  groups.push(await isolate(file,name==='specials'?5:8));
}
// A single scale for all four equally sized motion source sheets. No frame-specific stretching.
const motionScale=Math.min(...groups.slice(0,4).flatMap(g=>g.frames.map(f=>434/f.height)));
// Specials were supplied at a different source resolution; calibrate once from standing poses.
const motionHeight=median(groups[3].frames.map(f=>f.height))*motionScale;
const special=groups[4].frames;
const specialScale=Math.min(motionHeight/median([special[0].height,special[1].height,special[4].height]),...special.map(f=>448/f.width));
const all=[],report=[];
for(let row=0;row<5;row++){
  for(let col=0;col<groups[row].frames.length;col++){
    const f=groups[row].frames[col],scale=row===4?specialScale:motionScale;
    const w=Math.round(f.width*scale),h=Math.round(f.height*scale);
    const center=row===4?f.width/2:f.headX;
    const left=Math.round(256-center*scale),top=480-h;
    assert(left>=16&&top>=16&&left+w<=496&&top+h<=496,`Unsafe padding ${row}/${col}`);
    const tile=await empty(CELL,CELL).composite([{input:await sharp(f.buffer).resize(w,h).png().toBuffer(),left,top}]).png().toBuffer();
    const index=row*8+col;all.push({index,row,col,tile});
    await fs.writeFile(path.join(out,'frames',`${String(index).padStart(2,'0')}.png`),tile);
    report.push({index,action:names[row],sourceFrame:col+1,sourceBounds:{left:f.left,top:f.top,width:f.width,height:f.height},scale,left,top,width:w,height:h,bottom:480,hash:crypto.createHash('sha256').update(tile).digest('hex')});
  }
}
const atlas=await empty(4096,4096).composite(all.map(f=>({input:f.tile,left:f.col*512,top:f.row*512}))).png().toBuffer();
await fs.writeFile(path.join(out,'argentina-10-atlas-review-4096.png'),atlas);
const atlasRaw=await sharp(atlas).raw().toBuffer();
for(let i=0;i<64;i++){
  let count=0,edge=0;
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const alpha=atlasRaw[(((i>>3)*512+y)*4096+(i%8)*512+x)*4+3];
    if(alpha){count++;if(x===0||y===0||x===511||y===511)edge++;}
  }
  assert(i<37?count>1000:count===0,`Population ${i}`);assert.equal(edge,0,`Boundary ${i}`);
}

async function sheet(frames,columns,size,dest){
  const rows=Math.ceil(frames.length/columns),height=rows*(size+32),width=columns*size;
  const overlays=[];let svg=`<svg width="${width}" height="${height}">`;
  frames.forEach((f,i)=>{const x=i%columns*size,y=Math.floor(i/columns)*(size+32);svg+=`<text x="${x+12}" y="${y+24}" font-family="sans-serif" font-size="15" fill="#334155">${String(f.index).padStart(2,'0')} / ${names[f.row]} / ${f.col+1}</text><path d="M ${x} ${y+32+480/512*size} h ${size}" stroke="#c2cedc" stroke-width="1"/>`;});
  svg+='</svg>';
  overlays.push({input:Buffer.from(svg),left:0,top:0});
  for(let i=0;i<frames.length;i++)overlays.push({input:await sharp(frames[i].tile).resize(size,size).toBuffer(),left:i%columns*size,top:Math.floor(i/columns)*(size+32)+32});
  await sharp({create:{width,height,channels:4,background:'#edf2f7'}}).composite(overlays).png().toFile(dest);
}
await sheet(all,8,192,path.join(out,'contact-sheet.png'));
for(let row=0;row<5;row++)await sheet(all.filter(f=>f.row===row),row===4?5:4,320,path.join(out,`${names[row]}-review.png`));
const clips=[{id:'front',label:'正面行走',frames:[0,1,2,3,4,5,6,7]},{id:'right',label:'側面行走',frames:[8,9,10,11,12,13,14,15]},{id:'back',label:'背面行走',frames:[16,17,18,19,20,21,22,23]},{id:'idle',label:'待機眨眼',frames:[24,25,26,27,28,29,30,31],durations:[900,180,650,70,90,70,180,650]},...['吃東西','開心','睡覺','坐下','驚訝'].map((label,i)=>({id:`special-${i}`,label,frames:[32+i]}))];
await fs.writeFile(path.join(out,'animation.json'),JSON.stringify({status:'review-only; motion acceptance failed',image:'argentina-10-atlas-review-4096.png',width:4096,height:4096,columns:8,rows:8,cell:512,clips,baseFrameMs:100},null,2));
await fs.writeFile(path.join(out,'mechanical-report.json'),JSON.stringify({status:'Atlas structure passes; visual animation acceptance remains blocked',motionScale,specialScale,inputs:groups.map((g,i)=>({action:names[i],...g.meta})),checks:{dimensions:true,rgba:true,populated37:true,reserved27Transparent:true,cellBoundariesTransparent:true,sharedMotionScale:true,baselineAligned:true},frames:report},null,2));

const html=`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>阿根廷 10 號 · 動畫檢查</title><style>
*{box-sizing:border-box}body{margin:0;background:#101922;color:#e8eef6;font:16px system-ui;padding:28px;max-width:1300px;margin:auto}h1{margin:0 0 12px;font-size:28px}p{color:#b7c6d8;line-height:1.7}.note{padding:14px 18px;border:1px solid #c18e43;background:#352c20;border-radius:12px;color:#ffe2a8}.controls{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin:22px 0}button,select{font:inherit;background:#25364a;color:white;border:1px solid #51647a;border-radius:8px;padding:9px 14px;cursor:pointer}button[aria-pressed=true]{background:#287ca3}#cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.card{background:#192735;border:1px solid #364759;border-radius:14px;overflow:hidden}.card h2{font-size:17px;padding:0 16px}.card p{margin:8px 16px;font:13px monospace}canvas{display:block;width:100%;background:#eef2f6}.stage{margin-top:24px}.stage canvas{border-radius:12px}#specials{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-top:20px}.links a{color:#95d5ff;margin-right:20px}@media(max-width:750px){body{padding:16px}#cards{grid-template-columns:repeat(2,minmax(0,1fr))}#specials{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style><h1>阿根廷 10 號 · 37 格動畫檢查</h1><p>已去除外連棋盤背景、切格、統一尺度及腳底基線。保留原始步相，供逐格比較。</p><div class="note">待修正：三方向行走的換腳／連續步相不完整；待機仍有原畫輪廓差異；特殊姿勢的臉形與比例略有不同。這是審查版，尚未通過流暢度驗收。</div><div class="controls"><button id="play">暫停</button><button id="prev">上一格</button><button id="next">下一格</button><label>速度 <select id="speed"><option value="0.5">0.5×</option><option selected value="1">1×</option><option value="1.5">1.5×</option></select></label><label>背景 <select id="background"><option value="#eef2f6">淺色</option><option value="#243449">深色</option><option value="#49ab91">綠色</option></select></label></div><div id="cards"></div><div class="controls"><label>移動方向 <select id="direction"><option value="front">正面</option><option value="right">側面</option><option value="back">背面</option></select></label><button id="move" aria-pressed="false">開始移動</button><span>停止後切換待機，檢查姿勢銜接</span></div><div class="stage"><canvas id="stage" width="1100" height="260"></canvas></div><div id="specials"></div><p class="links"><a href="argentina-10-atlas-review-4096.png" download>下載 4096 atlas</a><a href="contact-sheet.png">37 格總覽</a><a href="qa-report.md">逐格檢查報告</a></p><script>
const clips=${JSON.stringify(clips)},img=new Image();img.src='data:image/png;base64,${atlas.toString('base64')}';
const main=clips.slice(0,4),states=main.map(clip=>({clip,at:0,elapsed:0,seen:new Set()}));let paused=false,speed=1,bg='#eef2f6',moving=false,worldX=80,walkElapsed=0,stageAt=0,last=0;window.qa={states,stageSeen:new Set(),idleWorldSamples:[]};
function draw(canvas,frame){const ctx=canvas.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#8ba0af';ctx.beginPath();ctx.moveTo(0,480/512*canvas.height);ctx.lineTo(canvas.width,480/512*canvas.height);ctx.stroke();ctx.drawImage(img,frame%8*512,Math.floor(frame/8)*512,512,512,0,0,canvas.width,canvas.height);}
for(const s of states){const card=document.createElement('div');card.className='card';card.innerHTML='<h2>'+s.clip.label+'</h2><canvas width="320" height="320"></canvas><p></p>';document.querySelector('#cards').append(card);s.canvas=card.querySelector('canvas');s.text=card.querySelector('p');}
for(const c of clips.slice(4)){const card=document.createElement('div');card.className='card';card.innerHTML='<h2>'+c.label+'</h2><canvas width="240" height="240"></canvas>';document.querySelector('#specials').append(card);c.canvas=card.querySelector('canvas');}
function render(){for(const s of states){const frame=s.clip.frames[s.at];draw(s.canvas,frame);s.seen.add(frame);s.text.textContent='frame '+frame+' · '+(s.at+1)+'/8';}for(const c of clips.slice(4))draw(c.canvas,c.frames[0]);}
function tick(t){const dt=Math.min(100,t-last||0);last=t;if(!paused){for(const s of states){s.elapsed+=dt*speed;let duration=s.clip.durations?.[s.at]??100;while(s.elapsed>=duration){s.elapsed-=duration;s.at=(s.at+1)%8;duration=s.clip.durations?.[s.at]??100;}}}
render();const canvas=document.querySelector('#stage'),ctx=canvas.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,1100,260);ctx.strokeStyle='#8ba0af';ctx.beginPath();ctx.moveTo(0,242);ctx.lineTo(1100,242);ctx.stroke();let frame;
if(moving){if(!paused){worldX+=dt*.08*speed;if(worldX>900)worldX=0;walkElapsed+=dt*speed;stageAt=Math.floor(walkElapsed/100)%8;}frame=clips.find(c=>c.id===document.querySelector('#direction').value).frames[stageAt];}else{frame=states[3].clip.frames[states[3].at];if(window.qa.idleWorldSamples.length<1000)window.qa.idleWorldSamples.push(worldX);}
window.qa.stageSeen.add(frame);window.qa.worldX=worldX;ctx.drawImage(img,frame%8*512,Math.floor(frame/8)*512,512,512,worldX,2,256,256);requestAnimationFrame(tick);}
document.querySelector('#play').onclick=()=>{paused=!paused;document.querySelector('#play').textContent=paused?'播放':'暫停';};
function step(delta){paused=true;document.querySelector('#play').textContent='播放';for(const s of states){s.at=(s.at+delta+8)%8;s.elapsed=0;}render();}
document.querySelector('#prev').onclick=()=>step(-1);document.querySelector('#next').onclick=()=>step(1);document.querySelector('#speed').onchange=e=>speed=Number(e.target.value);document.querySelector('#background').onchange=e=>bg=e.target.value;
document.querySelector('#move').onclick=()=>{moving=!moving;window.qa.idleWorldSamples=[];document.querySelector('#move').textContent=moving?'停止 → 待機':'開始移動';document.querySelector('#move').setAttribute('aria-pressed',String(moving));if(!moving){states[3].at=0;states[3].elapsed=0;}};
img.onload=()=>{window.qa.ready=true;requestAnimationFrame(tick);};
</script></html>`;
await fs.writeFile(path.join(out,'preview.html'),html);
console.log(JSON.stringify({out,motionScale,specialScale,frames:all.length,checks:'structure passed; motion not approved'},null,2));
