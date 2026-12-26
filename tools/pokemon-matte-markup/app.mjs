const $=s=>document.querySelector(s), DIRS=['正面','背面','左側','右側（鏡像）'];
const inventory=await fetch('data.json').then(r=>r.json());
let serverRecords={};try{serverRecords=await fetch('/api/matte-annotations').then(r=>{if(!r.ok)throw Error();return r.json();});}catch{}
let local={};try{local=JSON.parse(localStorage.getItem('pokemon-matte-marks-v1')||'{}');}catch{}
const records={...serverRecords};for(const [id,r]of Object.entries(local))if(!records[id]||r.clientUpdatedAt>records[id].clientUpdatedAt)records[id]=r;
const timers=new Map(), snapshots=new Map(), cards=[], iframe=$('#source');
let selected=0,version=null,ready=false,playing=false,shownFrame=0,epoch=0,sourceVideo=null,sourceViews=[],atlas=null,editing=false,activeMark=null,activeStage=null,zoomDirection=null,lastTick=0,frameOrigin=0;
let generation=0,lastCopied=-1,seekGeneration=0;const stageW=256,stageH=384;

function status(text,error=false,pending=false){$('#save-status').textContent=text;$('#save-status').className=error?'error':pending?'pending':'';}
function record(){return records[version.id] ||= {id:version.id,speciesId:inventory.species[selected].id,revision:version.revision,marks:[],note:'',status:'pending'};}
function persistLocal(){try{localStorage.setItem('pokemon-matte-marks-v1',JSON.stringify(records));}catch{status('本機備份空間不足；請匯出備份',true);}}
function queueSave(id=version.id){
 const r=records[id];r.clientUpdatedAt=new Date().toISOString();persistLocal();status('正在儲存…',false,true);clearTimeout(timers.get(id));
 timers.set(id,setTimeout(()=>saveRecord(id),220));renderRoster();
}
async function saveRecord(id){
 timers.delete(id);const body=JSON.stringify(records[id]);
 try{const response=await fetch('/api/matte-annotations',{method:'POST',headers:{'Content-Type':'application/json'},body});if(!response.ok)throw Error();const ack=await response.json();if(!ack.saved)throw Error();status('已儲存到本機檔案');}
 catch{status('暫存於瀏覽器；伺服器儲存失敗，可匯出備份',true);}
}
function renderRoster(){
 const q=$('#search').value.trim().toLowerCase();$('#roster').replaceChildren();
 inventory.species.forEach((s,index)=>{if(q&&!`${s.name} ${s.id}`.toLowerCase().includes(q))return;
  const count=s.versions.reduce((n,v)=>n+(records[v.id]?.marks?.length||0),0),clear=s.versions.some(v=>records[v.id]?.status==='clear');
  const b=document.createElement('button');b.className=index===selected?'selected':'';b.dataset.species=s.id;
  const name=document.createElement('span');name.textContent=s.name;const info=document.createElement('small');info.textContent=count?`${count} 筆標記`:clear?'已檢查':'未標示';b.append(name,info);b.onclick=()=>selectSpecies(index);$('#roster').append(b);
 });
}
function setEnabled(value){for(const id of ['play','previous-frame','next-frame','timeline','ellipse','brush','clean','undo'])$('#'+id).disabled=!value;}
function createStage(direction,zoom=false){
 const el=document.createElement('div');el.className='stage';el.dataset.direction=direction;
 const image=document.createElement('canvas'),ink=document.createElement('canvas');image.width=ink.width=stageW;image.height=ink.height=stageH;image.className='sprite';ink.className='ink';ink.setAttribute('aria-label',`${DIRS[direction]}灰色位置標示`);el.append(image,ink);
 const stage={el,image,ink,direction,zoom};ink.onpointerdown=e=>beginMark(e,stage);ink.onpointermove=e=>moveMark(e,stage);ink.onpointerup=e=>finishMark(e,stage);ink.onpointercancel=e=>finishMark(e,stage);return stage;
}
for(let direction=0;direction<4;direction++){
 const card=document.createElement('article');card.className='card';const stage=createStage(direction);cards.push(stage);
 const caption=document.createElement('div');caption.className='caption';const label=document.createElement('strong');label.textContent=DIRS[direction];const b=document.createElement('button');b.textContent='放大標示';b.onclick=()=>openZoom(direction);caption.append(label,b);card.append(stage.el,caption);$('#views').append(card);
}
let zoomStage=null;
function openZoom(direction){if(!ready)return;pause();zoomDirection=direction;$('#zoom-title').textContent=`${inventory.species[selected].name} · ${DIRS[direction]} · 第 ${shownFrame+1} 格`;
 zoomStage=createStage(direction,true);$('#zoom-stage').replaceChildren(zoomStage.el);zoomStage.image.getContext('2d').drawImage(cards[direction].image,0,0);applyBackground();renderInk();$('#zoom').showModal();}
$('#close-zoom').onclick=()=>$('#zoom').close();$('#zoom').onclose=()=>{zoomStage=null;zoomDirection=null;};
function applyBackground(){for(const s of [...cards,...(zoomStage?[zoomStage]:[])])s.el.style.backgroundColor=$('#background').value;}
function pause(){playing=false;sourceVideo?.pause();$('#play').textContent='▶ 播放';}
function renderInk(){
 if(!version)return;
 for(const s of [...cards,...(zoomStage?[zoomStage]:[])]){
  const c=s.ink.getContext('2d');c.clearRect(0,0,stageW,stageH);
  for(const m of [...record().marks,...(activeMark?[activeMark]:[])])if(m.frame===shownFrame&&m.direction===s.direction)drawMark(c,m);
 }
}
function drawMark(ctx,m){
 ctx.strokeStyle='#ff415c';ctx.fillStyle='#ff415c';ctx.lineWidth=2.4;ctx.lineCap=ctx.lineJoin='round';
 const p=m.points.map(([x,y])=>[x*stageW,y*stageH]);if(!p.length)return;ctx.beginPath();
 if(m.tool==='ellipse'){
  const a=p[0],b=p[p.length-1],rx=Math.max(4,Math.abs(b[0]-a[0])/2),ry=Math.max(4,Math.abs(b[1]-a[1])/2);ctx.ellipse((a[0]+b[0])/2,(a[1]+b[1])/2,rx,ry,0,0,Math.PI*2);
 }else {ctx.moveTo(...p[0]);for(const point of p.slice(1))ctx.lineTo(...point);if(p.length===1)ctx.lineTo(p[0][0]+.1,p[0][1]+.1);}ctx.stroke();
}
function point(e,stage){const b=stage.ink.getBoundingClientRect();return [Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))];}
let tool='ellipse';
function beginMark(e,stage){
 if(!ready||e.button!==0)return;e.preventDefault();pause();editing=true;activeStage=stage;stage.ink.setPointerCapture(e.pointerId);
 const now=new Date().toISOString();activeMark={id:crypto.randomUUID(),frame:shownFrame,direction:stage.direction,directionLabel:DIRS[stage.direction],tool,points:[point(e,stage)],otherFramesAlso:$('#all-frames').checked,createdAt:now,revision:version.revision};
 if(tool==='ellipse')activeMark.points.push([...activeMark.points[0]]);renderInk();
}
function moveMark(e,stage){if(!activeMark||stage!==activeStage)return;const p=point(e,stage);if(activeMark.tool==='ellipse')activeMark.points[1]=p;else if(activeMark.points.length<3000)activeMark.points.push(p);renderInk();}
function finishMark(e,stage){
 if(!activeMark||stage!==activeStage)return;moveMark(e,stage);const mark=activeMark,owner=record(),ownerVersion=version,cleanImage=cards[stage.direction].image.toDataURL('image/png');
 owner.marks.push(mark);owner.status='marked';activeMark=null;activeStage=null;editing=false;renderInk();renderMarkList();queueSave(owner.id);
 const key=`${ownerVersion.id}:${ownerVersion.revision}:${mark.frame}:${mark.direction}`;
 if(!snapshots.has(key))snapshots.set(key,fetch('/api/matte-snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:ownerVersion.id,revision:ownerVersion.revision,frame:mark.frame,direction:mark.direction,png:cleanImage})}).then(async r=>{if(!r.ok)throw Error();return (await r.json()).path;}));
 snapshots.get(key).then(file=>{mark.snapshot=file;queueSave(owner.id);}).catch(()=>status('標記已暫存，截圖儲存失敗；請匯出備份',true));
 if(sourceVideo)sourceVideo.currentTime=Math.min(sourceVideo.duration-.001,(shownFrame+.5)/version.fps);
}
function renderMarkList(){
 const marks=record().marks;$('#mark-count').textContent=marks.length?`${marks.length} 筆灰色位置標記`:'目前沒有標記';$('#mark-list').replaceChildren();
 for(const [i,m]of marks.entries()){
  const row=document.createElement('div');row.className='mark-row';const text=document.createElement('div');text.textContent=`${i+1}. ${DIRS[m.direction]} · 第 ${m.frame+1} 格`;
  if(m.otherFramesAlso){const small=document.createElement('small');small.textContent='　其他影格也有';text.append(small);}
  const buttons=document.createElement('div'),jump=document.createElement('button'),remove=document.createElement('button');jump.textContent='查看';remove.textContent='移除';
  jump.onclick=async()=>{await seek(m.frame);openZoom(m.direction);};remove.onclick=()=>{record().marks=record().marks.filter(x=>x.id!==m.id);record().status=record().marks.length?'marked':'pending';queueSave();renderInk();renderMarkList();};buttons.append(jump,remove);row.append(text,buttons);$('#mark-list').append(row);
 }
}
function frameLabels(){
 $('#timeline').value=shownFrame;$('#frame-label').textContent=`第 ${shownFrame+1} / ${version.frameCount} 格`;
 if(zoomStage)$('#zoom-title').textContent=`${inventory.species[selected].name} · ${DIRS[zoomDirection]} · 第 ${shownFrame+1} 格`;
}
function capture(frame){
 if(editing)return;shownFrame=Math.max(0,Math.min(version.frameCount-1,frame));lastCopied=shownFrame;
 for(let d=0;d<4;d++){
  const ctx=cards[d].image.getContext('2d');ctx.clearRect(0,0,stageW,stageH);
  if(version.kind==='review')ctx.drawImage(sourceViews[d],0,0,stageW,stageH);
  else {
   const facing=['down','up','right','right'][d],row=Math.max(0,version.directions.indexOf(facing)),cw=version.cellWidth,ch=version.cellHeight;
   ctx.save();if(d===2){ctx.translate(stageW,0);ctx.scale(-1,1);}ctx.drawImage(atlas,(shownFrame%version.columns)*cw,row*ch,cw,ch,0,(stageH-stageW)/2,stageW,stageW);ctx.restore();
  }
 }
 if(zoomStage){const ctx=zoomStage.image.getContext('2d');ctx.clearRect(0,0,stageW,stageH);ctx.drawImage(cards[zoomDirection].image,0,0);}
 frameLabels();renderInk();
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function seek(frame){
 if(!ready||editing)return;pause();frame=Math.max(0,Math.min(version.frameCount-1,frame));
 if(version.kind==='atlas'){capture(frame);return;}
 const g=generation,sg=++seekGeneration;sourceVideo.currentTime=Math.min(sourceVideo.duration-.001,(frame+.5)/version.fps);
 for(let i=0;i<100;i++){if(g!==generation||sg!==seekGeneration)return;const rendered=iframe.contentWindow.pokemonRenderedFrame;if(rendered===frame&&sourceVideo.readyState>=2){capture(frame);return;}await sleep(20);}
 $('#loading').textContent='這一格仍未載入，請再按上一格或下一格。';
}
async function selectSpecies(index,versionId){
 if(editing)return;pause();if($('#zoom').open)$('#zoom').close();selected=(index+inventory.species.length)%inventory.species.length;const s=inventory.species[selected];
 version=s.versions.find(v=>v.id===versionId)||s.versions[0];const g=++generation;ready=false;lastCopied=-1;setEnabled(false);sourceVideo=null;sourceViews=[];atlas=null;
 $('#name').textContent=s.name;$('#position').textContent=`${selected+1} / ${inventory.species.length} · ${s.id}`;$('#version').replaceChildren();
 for(const v of s.versions){const o=document.createElement('option');o.value=v.id;o.textContent=v.label;o.selected=v.id===version.id;$('#version').append(o);}
 $('#timeline').max=version.frameCount-1;$('#note').value=record().note||'';$('#loading').textContent='正在載入四方向…';renderRoster();renderMarkList();applyBackground();
 for(const c of cards){c.image.getContext('2d').clearRect(0,0,stageW,stageH);c.ink.getContext('2d').clearRect(0,0,stageW,stageH);}
 try{
  if(version.kind==='atlas'){
   iframe.src='about:blank';const image=new Image();await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=reject;image.src=version.file;});if(g!==generation)return;atlas=image;
  }else {
   await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('載入時間較長，請再選一次')),20000);iframe.onload=()=>{clearTimeout(timer);resolve();};iframe.src=version.url;});if(g!==generation)return;
   for(let i=0;i<400;i++){
    if(g!==generation)return;sourceVideo=iframe.contentDocument.querySelector('video');sourceViews=[...iframe.contentDocument.querySelectorAll('.views canvas')];
    if(sourceVideo?.readyState>=2&&sourceViews.length===4&&iframe.contentWindow.pokemonRenderedFrame>=0)break;
    if(i===399)throw Error('來源預覽未就緒，請重新選擇');await sleep(50);
   }
   sourceVideo.pause();
  }
  if(g!==generation)return;ready=true;setEnabled(true);shownFrame=0;if(version.kind==='review')await seek(0);else capture(0);$('#loading').textContent='直接在灰色位置拖曳圈選；要看細小位置，可按「放大標示」。';
  status(Object.keys(records).length?'標記會自動儲存到本機':'準備好，標記會自動儲存');
 }catch(e){if(g===generation){$('#loading').textContent=`載入失敗：${e.message||'請重新選擇'}`;status('角色載入失敗，已有標記仍保留',true);}}
}
function tick(now){
 if(playing&&ready&&!editing){
  if(version.kind==='atlas'){const f=(frameOrigin+Math.floor((now-epoch)/1000*version.fps))%version.frameCount;if(f!==lastCopied)capture(f);}
  else {const f=iframe.contentWindow.pokemonRenderedFrame;if(Number.isInteger(f)&&f!==lastCopied)capture(f);if(sourceVideo.ended){sourceVideo.currentTime=.5/version.fps;sourceVideo.play().catch(()=>pause());}}
 }
 requestAnimationFrame(tick);
}
$('#play').onclick=async()=>{if(!ready)return;if(playing){pause();return;}playing=true;epoch=performance.now();frameOrigin=shownFrame;$('#play').textContent='❚❚ 暫停';if(sourceVideo)try{await sourceVideo.play();}catch{pause();}};
$('#previous-frame').onclick=()=>seek(shownFrame-1);$('#next-frame').onclick=()=>seek(shownFrame+1);$('#timeline').oninput=e=>seek(Number(e.target.value));
$('#previous-species').onclick=()=>selectSpecies(selected-1);$('#next-species').onclick=()=>selectSpecies(selected+1);$('#version').onchange=e=>selectSpecies(selected,e.target.value);$('#search').oninput=renderRoster;$('#background').onchange=applyBackground;
for(const id of ['ellipse','brush'])$('#'+id).onclick=()=>{tool=id;for(const t of ['ellipse','brush']){$('#'+t).classList.toggle('active',t===id);$('#'+t).setAttribute('aria-pressed',String(t===id));}};
$('#undo').onclick=()=>{const r=record(),mark=r.marks.pop();if(!mark)return;r.status=r.marks.length?'marked':'pending';queueSave();renderMarkList();seek(mark.frame);};
$('#note').oninput=e=>{record().note=e.target.value;queueSave();};
$('#clean').onclick=()=>{if(record().marks.length){$('#loading').textContent='這個版本已有灰色標記；若要記錄沒有灰色，請先移除標記。';return;}record().status='clear';queueSave();$('#loading').textContent='已記錄這個版本檢查完成；你仍可繼續標示其他位置。';};
$('#export').onclick=()=>{const data={schemaVersion:1,exportedAt:new Date().toISOString(),annotations:records},a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.href=url;a.download='pokemon-gray-marks.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
window.addEventListener('beforeunload',()=>persistLocal());
$('#total').textContent=`${inventory.species.length} 隻`;requestAnimationFrame(tick);await selectSpecies(0);
