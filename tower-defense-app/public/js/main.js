
// iOS has ignored user-scalable=no since iOS 10, and touch-action: manipulation still permits
// pinch — it only removes the double-tap zoom delay. Refusing the WebKit gesture events is the
// only reliable way to decline a pinch, and it matters beyond appearance: once iOS claims the
// touch stream for a zoom, a control holding a finger may never receive touchend, leaving it
// stuck down.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, event => event.preventDefault(), { passive: false });
}
document.addEventListener('touchmove', event => {
  if (event.touches.length > 1) event.preventDefault();
}, { passive: false });

import { ABILITIES, DIFFICULTIES, MAPS, TOWERS, WORLD, towerStats } from './content.js?v=20260809-path-grid-1';
import { CrystalAudio } from './audio.js?v=20261229-mix';
import { requestJson, startQuestionSession, socketRequest } from './session-start.js?v=20261120-battle-1';
import { MAP_ART, MAP_THUMB, TOWER_ART, atlasPosition } from './assets.js?v=20260817-thumbs';

const $=id=>document.getElementById(id);
const previewRoute=location.pathname.endsWith('/preview');
const launchParams=new URLSearchParams(location.search);
const classroomPreview=previewRoute&&launchParams.has('classroom');
const autoJoinRoom=launchParams.get('autojoin')==='1'?launchParams.get('room'):null;
const preview=previewRoute&&!classroomPreview;
const socket=preview?null:io('/tower-defense',{auth:{preview:classroomPreview},tryAllTransports:true});
const audio=new CrystalAudio();
const towerOrder=['bolt','cannon','frost','storm','prism','beacon'];
const mapOrder=['starport','moonwood','embercore'];
const { t, server: serverText, lang: uiLang, locale } = window.BuiI18n;
const targetNames={first:t('td.targetFirst'),last:t('td.targetLast'),strongest:t('td.targetStrongest'),weakest:t('td.targetWeakest')};
const profileKey='buio-crystal-bastion-profile-v1';
let profile=loadProfile();
let selectedMap=null;
let classroom=preview?{code:null,hostName:t('td.previewMode'),setTitle:t('td.defaultBank'),phase:'preview'}:null;
let roomsTimer=null,joining=false,classroomStarted=false,lastClassroomStateAt=0;
let joinRetryTimer=null;
let pendingRoom=null,joinAttempt=0,joinGeneration=0;
let simulation=null,scene=null,phaserGame=null,questionSessionId=null;
let selectedTowerId=null,panelSignature='',questionTimer=null,questionDeadline=0,activeQuestion=null,answering=false;
let questionRequest=null, questionCloseTimer=null, pendingAnswer=null;
let lastHudSignature='',lastSoundAt=new Map(),modalWasPaused=false;
let nextHudUpdate=0;
let deploymentAbort=null,sessionStartKey=null,audioFailureReported=false;
let battleRuntime=null,startTimer=null,serverOffset=0,battleStarted=false,networkWasPaused=null;
let lastSelectedMap=null,mapSelectionRequest=0;
// A battle runs on this device. Keep a copy so that reopening the page, here or
// on the backup address, returns to it instead of starting the map again.
const battleKey='buio-td-battle-v1';
let battleStartKey=null,savedBattle=null,resumedBattle=null,battleSavedAt=0;
function saveBattle(force=false){
  if(preview||!simulation||!battleStarted||!classroom?.startedAt||classroom.phase==='ended')return;
  const now=performance.now();if(!force&&now-battleSavedAt<3000)return;battleSavedAt=now;
  try{localStorage.setItem(battleKey,JSON.stringify({code:classroom.code,startedAt:classroom.startedAt,playerKey:classroom.playerKey,startKey:battleStartKey,
    updatedAt:Date.now(),answer:pendingAnswer!==null&&activeQuestion?{token:activeQuestion.token,answerIndex:pendingAnswer}:null,battle:simulation.snapshot()}));}catch{}
}
function readBattle(){
  try{
    const saved=JSON.parse(localStorage.getItem(battleKey));
    return saved?.code===classroom.code&&saved.startedAt===classroom.startedAt&&saved.playerKey===classroom.playerKey&&typeof saved.startKey==='string'&&saved.battle?.state?.mapId===selectedMap?saved:null;
  }catch{return null;}
}
function clearBattle(){savedBattle=null;resumedBattle=null;try{localStorage.removeItem(battleKey);}catch{}}
// Reloading returns to the same classroom without choosing it again.
function rememberRoom(code){
  const url=new URL(location.href);
  if(code){url.searchParams.set('room',code);url.searchParams.set('autojoin','1');}
  else{url.searchParams.delete('room');url.searchParams.delete('autojoin');}
  history.replaceState(history.state,'',url);
}
async function continueBattle({battle,answer}){
  showToast(t('td.battleResumed'),'success');
  if(['won','lost'].includes(battle.state.phase)){finishCampaign(battle.state.phase==='won');return;}
  if(!answer)return;
  // An answer was on its way when the page closed. The server grades each
  // question once, so asking again returns the same result and its reward.
  try{
    const result=await quizRequest('answer',{sessionId:questionSessionId,...answer},new AbortController().signal);
    if(simulation){simulation.grantQuizReward(result);saveBattle(true);}
  }catch{}
}
const traceId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
const diagnosticStarted=performance.now(),diagnostics=[];
let pendingDiagnostics=[];
function diagnostic(stage,detail={}){
  const item={traceId,stage,elapsedMs:Math.round(performance.now()-diagnosticStarted),...detail};
  diagnostics.push(item);if(diagnostics.length>64)diagnostics.shift();
  pendingDiagnostics.push(item);if(pendingDiagnostics.length>64)pendingDiagnostics.shift();
  try{sessionStorage.setItem('buio-tower-diagnostics',JSON.stringify(diagnostics));}catch{}
  flushDiagnostics();
}
function flushDiagnostics(){
  if(!socket?.connected)return;
  for(const item of pendingDiagnostics.splice(0))socket.emit('client:diagnostic',item);
}
function showBattleGate(message){$('battleGate').hidden=false;$('battleGateMessage').textContent=message;}
function hideBattleGate(){$('battleGate').hidden=true;}
function sendPrepared(ready){
  if(!socket?.connected||!classroom)return;
  socket.timeout(5000).emit('player:prepared',{ready,mapId:selectedMap,sessionId:questionSessionId},(error,response)=>{
    if(error){if(ready&&scene) setTimeout(()=>sendPrepared(true),1500);return;}
    if(!response?.ok)return;
    if(response.phase==='playing'){
      classroomStarted=true;classroom.phase='playing';classroom.startedAt=response.startedAt;
      scheduleBattleStart();
    }
  });
}
function scheduleBattleStart(){
  clearTimeout(startTimer);
  if(!scene||!classroomStarted||!simulation)return;
  if(battleStarted){hideBattleGate();return;}
  const current=simulation;
  showBattleGate(t('td.startingTogether'));
  startTimer=setTimeout(()=>{
    if(simulation!==current||!scene||!classroomStarted)return;
    battleStarted=true;current.togglePause(false);
    if(resumedBattle){const resumed=resumedBattle;resumedBattle=null;void continueBattle(resumed);}hideBattleGate();audio.startMusic(MAPS[selectedMap].weather);
    diagnostic('battle-start',{durationMs:Math.max(0,Date.now()+serverOffset-(classroom?.startedAt||Date.now()))});
    emitClassroomState('playing',true);
  },Math.max(0,(classroom?.startedAt||0)-Date.now()-serverOffset));
}

function unlockAudio(){
  // Safari can leave resume() pending until the student's next tap. Sound must
  // never hold up a teacher-triggered start or a question request.
  void audio.unlock().catch(error=>{if(!audioFailureReported){audioFailureReported=true;console.warn('[tower-defense] audio unavailable',error);}});
}
function cancelDeployment(){deploymentAbort?.abort();deploymentAbort=null;sessionStartKey=null;}

let phaserScript,battlefieldModules;
function loadPhaser(){
  if(window.Phaser?.Scene)return Promise.resolve();
  phaserScript??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    const timer=setTimeout(()=>finish(new Error(t('td.retryDeployHint'))),25000);
    function finish(error){
      clearTimeout(timer);
      script.onload=script.onerror=null;
      if(error){script.remove();reject(error);}
      else resolve();
    }
    script.src='/vendor/phaser/4.2.1/phaser.min.js';
    script.async=true;
    script.setAttribute('data-bui-optional','');
    script.onload=()=>finish(window.Phaser?.Scene?null:new Error(t('td.retryDeployHint')));
    script.onerror=()=>finish(new Error(t('td.retryDeployHint')));
    document.head.append(script);
  }).catch(error=>{phaserScript=null;throw error;});
  return phaserScript;
}

function loadBattlefield(){
  battlefieldModules??=Promise.all([
    loadPhaser().then(()=>import('./BattleScene.js?v=20261120-battle-1')),
    import('./battle-runtime.js?v=20261120-battle-1'),
    import('./simulation.js?v=20261212-resume-1'),
  ]).catch(error=>{battlefieldModules=null;throw error;});
  return battlefieldModules;
}

function loadProfile(){
  try{
    const parsed=JSON.parse(localStorage.getItem(profileKey)||'{}');
    return {unlocked:Array.isArray(parsed.unlocked)&&parsed.unlocked.length?parsed.unlocked:['starport'],completed:Array.isArray(parsed.completed)?parsed.completed:[],bestScores:parsed.bestScores&&typeof parsed.bestScores==='object'?parsed.bestScores:{},totalCorrect:Number(parsed.totalCorrect)||0};
  }catch{return{unlocked:['starport'],completed:[],bestScores:{},totalCorrect:0};}
}

function saveProfile(){try{localStorage.setItem(profileKey,JSON.stringify(profile));}catch{}}
function showScreen(id){document.querySelectorAll('.screen').forEach(screen=>screen.classList.toggle('active',screen.id===id));}
function requestHeaders(){return previewRoute?{'x-buio-preview':'1'}:{};}

async function api(path,{method='GET',body,signal,timeoutMs}={}){
  try{return await requestJson(`/api/tower-defense${path}`,{method,signal,credentials:'include',headers:{...requestHeaders(),...(path==='/session'?{'X-BuiO-Trace':traceId}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined},{timeoutMs});}
  catch(error){
    if(error.code==='REQUEST_TIMEOUT')error.message=t('td.syncTimeout');
    else if(error.code==='BAD_RESPONSE')error.message=t('td.badResponse');
    else if(error.status)error.message=serverText(error.message)||t('td.connectFailed');
    throw error;
  }
}

function renderMenu(){
  $('mapSelector').innerHTML=mapOrder.map((id,index)=>{
    const map=MAPS[id],color=`#${map.palette.accent.toString(16).padStart(6,'0')}`;
    return `<button class="map-card ${selectedMap===id?'selected':''}" data-map="${id}" style="--map-color:${color}33;--map-image:url('${MAP_THUMB[id]}')"><span class="map-number">${index+1}</span><span class="route-badge">${t('td.entrances',{count:map.paths.length})}</span><b>${map.name}</b><small>${map.subtitle}</small></button>`;
  }).join('');
  const best=Object.values(profile.bestScores);const highest=best.length?Math.max(...best):0;
  $('campaignRecord').innerHTML=t('td.campaignRecord',{done:profile.completed.length,best:highest.toLocaleString(locale),correct:profile.totalCorrect});
  document.querySelectorAll('[data-map]').forEach(button=>button.addEventListener('click',()=>selectBattlefield(button.dataset.map)));
}

function escapeHtml(value){return String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#039;');}

// The Chinese honorific trails the name; English has no equivalent to append.
function teacherLabel(name){
  const value=String(name||t('td.teacherFallback'));
  if(uiLang!=='zh-HK')return value;
  return value.endsWith('老師')?value:`${value}老師`;
}

let loadingRooms = false;
async function loadRooms(){
  if (preview || joining || classroom || document.hidden || loadingRooms) return;
  loadingRooms = true;
  try{
    const response=await fetch('/api/tower-defense/sessions',{credentials:'include',headers:requestHeaders()});
    const data=await response.json();
    if (!response.ok) throw new Error('Could not read classrooms');
    if (joining || classroom || document.hidden) return;
    const list=$('roomList');
    if(!data.sessions?.length){list.innerHTML=`<div class="room-empty"><i></i>${escapeHtml(t('td.roomsEmpty'))}</div>`;return;}
    list.innerHTML=data.sessions.map(room=>`<button class="classroom-room" data-room="${room.code}"><span class="room-sigil">◇</span><span><b>${escapeHtml(teacherLabel(room.hostName))}</b><small>${escapeHtml(t('td.roomMeta',{title:room.setTitle,players:room.players}))}</small></span><em>${escapeHtml(t(room.phase==='lobby'?'td.phaseLobby':'td.phaseLive'))}</em></button>`).join('');
    document.querySelectorAll('[data-room]').forEach(button=>button.addEventListener('click',()=>joinRoom(button.dataset.room)));
  }catch{if (!joining && !classroom && !document.hidden) $('roomList').innerHTML=`<div class="room-empty error">${escapeHtml(t('td.roomsFailed'))}</div>`;}
  finally { loadingRooms = false; }
}

function beginRoomDiscovery(){
  if(roomsTimer)return;
  void loadRooms();
  roomsTimer=setInterval(loadRooms,3000);
}

function joinRoom(code){
  if(joining||!socket||!code)return;
  if(pendingRoom!==code)joinAttempt=0;
  pendingRoom=code;
  clearTimeout(joinRetryTimer);
  if(!socket.connected){socket.connect();return;}
  joining=true;$('joinError').textContent='';
  const attempt=++joinAttempt;
  const generation=++joinGeneration;
  const previousMap=classroom?.code===code?(selectedMap||lastSelectedMap):null;
  const joinSentAt=Date.now();
  socket.timeout(4000).emit('player:join',{code,name:t('td.studentFallback')},(error,response)=>{
    if(generation!==joinGeneration||pendingRoom!==code)return;
    joining=false;
    if(error){
      if(!socket.connected)return; // Reconnect will join the pending code.
      if(attempt<3){
        if(attempt===1){joinRetryTimer=setTimeout(()=>joinRoom(code),500);return;}
        socket.disconnect();socket.connect();
        return;
      }
      pendingRoom=null;joinAttempt=0;
      if(simulation&&classroom?.code===code){
        showBattleGate(t('td.reconnectingBattle'));
        $('battleReconnect').hidden=false;
      }else if(classroom?.code===code){
        $('deploymentStatus').textContent=t('td.joinFailed');
      }else{
        $('joinError').textContent=t('td.joinFailed');
        beginRoomDiscovery();
      }
      return;
    }
    pendingRoom=null;joinAttempt=0;
    if(!response?.ok&&classroom?.code===code){
      leaveClassroom(serverText(response?.message)||t('td.roomClosed'));
      return;
    }
    if(!response?.ok){$('joinError').textContent=serverText(response?.message)||t('td.joinFailed');beginRoomDiscovery();void loadRooms();return;}
    clearInterval(roomsTimer);roomsTimer=null;
    $('battleReconnect').hidden=true;
    if(classroom?.code!==response.code){cancelDeployment();lastSelectedMap=null;}
    mapSelectionRequest++;
    classroom={code:response.code,playerKey:response.playerKey,hostName:response.hostName,setTitle:response.setTitle,phase:response.phase,startedAt:response.startedAt};
    if(response.serverNow)serverOffset=response.serverNow-(joinSentAt+Date.now())/2;
    classroomStarted=response.phase==='playing';selectedMap=response.mapId||null;
    if(!preview)rememberRoom(response.code);
    $('classroomHost').textContent=teacherLabel(response.hostName);$('classroomSet').textContent=response.setTitle;
    if(simulation){
      if(scene&&battleStarted&&networkWasPaused!==null){simulation.togglePause(networkWasPaused);networkWasPaused=null;}
      if(scene&&!classroomStarted)showBattleGate(t('td.battleReady'));
      sendPrepared(!!scene);scheduleBattleStart();return;
    }
    $('deploymentStatus').textContent=t(classroomStarted?'td.pickThenDeploy':'td.pickFirst');
    showScreen('menuScreen');renderMenu();
    savedBattle=classroomStarted&&selectedMap?readBattle():null;
    if(selectedMap)startCampaign();
    else if(previousMap&&!selectedMap)selectBattlefield(previousMap);
  });
}

function selectBattlefield(mapId){
  if(!MAPS[mapId]||simulation||deploymentAbort)return;
  lastSelectedMap=mapId;
  const request=++mapSelectionRequest;
  selectedMap=mapId;renderMenu();audio.sfx('ui');
  if(preview){
    const button=$('startCampaignBtn');button.disabled=false;button.classList.remove('classroom-wait');button.querySelector('span').textContent=t('td.previewThisMap');$('deploymentStatus').textContent=t('td.previewLead');
    return;
  }
  $('deploymentStatus').textContent=t('td.syncingMap');
  sendMapChoice(mapId,request);
}

function sendMapChoice(mapId,request,attempt=0){
  if(request!==mapSelectionRequest||!socket?.connected)return;
  socket.timeout(5000).emit('player:select-map',{mapId},(error,response)=>{
    if(request!==mapSelectionRequest)return;
    if(error){
      if(socket.connected&&attempt===0){setTimeout(()=>sendMapChoice(mapId,request,attempt+1),500);return;}
      if(socket.connected&&classroom){
        selectedMap=null;lastSelectedMap=null;
        joinRoom(classroom.code);
      }
      return;
    }
    if(!response?.ok){
      selectedMap=null;lastSelectedMap=null;
      $('deploymentStatus').textContent=serverText(response?.message)||t('td.mapPickFailed');
      if(classroom)joinRoom(classroom.code);
      return;
    }
    $('deploymentStatus').textContent=t(response.shouldStart?'td.deploying':'td.readyWaiting');
    startCampaign();
  });
}

function renderTowerDock(){
  $('towerCards').innerHTML=towerOrder.map((id,index)=>{const tower=TOWERS[id],color=`#${tower.color.toString(16).padStart(6,'0')}`,position=atlasPosition(TOWER_ART.frames[id],TOWER_ART.columns,TOWER_ART.rows);return `<button class="tower-card" data-tower="${id}" style="--tower-color:${color}" title="${tower.description}"><kbd>${index+1}</kbd><span class="tower-portrait" style="--sprite-x:${position.x}%;--sprite-y:${position.y}%"></span><b>${tower.name}</b><small><span>${tower.role}</span><strong>● ${tower.cost}</strong></small></button>`;}).join('');
  document.querySelectorAll('[data-tower]').forEach(bindTowerCard);
}

function clientToWorld(clientX,clientY){
  const canvas=$('gameCanvas').querySelector('canvas');if(!canvas)return null;
  const rect=canvas.getBoundingClientRect();
  if(clientX<rect.left||clientX>rect.right||clientY<rect.top||clientY>rect.bottom)return null;
  return {x:(clientX-rect.left)*WORLD.width/rect.width,y:(clientY-rect.top)*WORLD.height/rect.height};
}

function bindTowerCard(button){
  let drag=null,suppressClick=false;
  button.draggable=true;
  button.addEventListener('click',()=>{if(suppressClick){suppressClick=false;return;}selectBuildTower(button.dataset.tower);});
  button.addEventListener('dragstart',event=>{
    if(!simulation||!scene){event.preventDefault();return;}
    scene.setPlacement(button.dataset.tower);
    document.querySelectorAll('[data-tower]').forEach(card=>card.classList.toggle('selected',card===button));
    event.dataTransfer?.setData('text/plain',button.dataset.tower);if(event.dataTransfer)event.dataTransfer.effectAllowed='copy';
  });
  button.addEventListener('dragend',()=>scene?.setPlacementPointer(0,0,false));
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0||!simulation||!scene)return;
    drag={pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,active:false};
    button.setPointerCapture?.(event.pointerId);
  });
  button.addEventListener('pointermove',event=>{
    if(!drag||drag.pointerId!==event.pointerId)return;
    if(!drag.active&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)>7){
      drag.active=true;scene.setPlacement(button.dataset.tower);
      document.querySelectorAll('[data-tower]').forEach(card=>card.classList.toggle('selected',card===button));
    }
    if(!drag.active)return;
    const point=clientToWorld(event.clientX,event.clientY);scene.setPlacementPointer(point?.x||0,point?.y||0,!!point);
  });
  button.addEventListener('pointerup',event=>{
    if(!drag||drag.pointerId!==event.pointerId)return;
    if(drag.active){
      suppressClick=true;const point=clientToWorld(event.clientX,event.clientY);
      if(point){scene.setPlacementPointer(point.x,point.y,true);scene.handleWorldClick(point.x,point.y);}
      else scene.setPlacementPointer(0,0,false);
      setTimeout(()=>{suppressClick=false;},0);
    }
    drag=null;
  });
  button.addEventListener('pointercancel',()=>{if(drag?.active)scene?.setPlacementPointer(0,0,false);drag=null;});
}

async function startCampaign(){
  if(!selectedMap||deploymentAbort)return;
  const controller=deploymentAbort=new AbortController();
  // The same key returns the same question session, with its streak and order.
  const saved=savedBattle;
  if(saved)sessionStartKey=saved.startKey;
  sessionStartKey ||= crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),value=>value.toString(16).padStart(2,'0')).join('');
  const mapId=selectedMap;
  const button=$('startCampaignBtn');button.disabled=true;button.querySelector('span').textContent=t('td.preparingBattle');
  $('deploymentStatus').textContent='';
  try{
    unlockAudio();
    const [response,[{BattleScene},{mountBattle},{TowerDefenseSimulation}]]=await Promise.all([
      startQuestionSession(api,{roomCode:classroom?.code||undefined,startRequestId:sessionStartKey},controller.signal,{diagnostic,preferSocket:true,fallback:socket?(body,signal)=>socketRequest(socket,'question:session',body,signal):undefined}),
      loadBattlefield(),
    ]);
    if(controller.signal.aborted)return;
    questionSessionId=response.sessionId;
    const startKey=sessionStartKey;
    sessionStartKey=null;
    teardownGame();
    savedBattle=null;resumedBattle=null;battleStartKey=startKey;
    if(saved)try{simulation=TowerDefenseSimulation.restore(saved.battle);resumedBattle=saved;}catch(error){console.warn('[tower-defense] saved battle not usable',error);}
    simulation??=new TowerDefenseSimulation({mapId,seed:Date.now()});
    if(!preview)simulation.togglePause(true);
    showBattleGate(t('td.preparingBattle'));
    deploymentStatus.textContent='';
    showScreen('gameScreen');
    $('mapChapter').textContent=t('td.chapterTier',{chapter:MAPS[selectedMap].chapter,tier:DIFFICULTIES.guardian.name});
    $('mapName').textContent=MAPS[selectedMap].name;
    battleRuntime=mountBattle(simulation, lifecycle=>new BattleScene(simulation,{
      ...lifecycle,
      onState:updateHud,
      onEvent:handleGameEvent,
      onSlowFrame:detail=>diagnostic('slow-battle',detail),
      onTowerSelected:tower=>{selectedTowerId=tower?.id||null;document.querySelectorAll('[data-tower]').forEach(button=>button.classList.remove('selected'));renderTowerPanel(tower,true);},
      onActionResult:handleActionResult,
    }),{
      diagnostic,
      onUnavailable:()=>{scene=null;audio.stopMusic();showBattleGate(t('td.preparingBattle'));sendPrepared(false);},
      onReady:readyScene=>{
        scene=readyScene;phaserGame=readyScene.game;
        if(preview||battleStarted){hideBattleGate();audio.startMusic(MAPS[mapId].weather);if(!preview)sendPrepared(true);}
        else {showBattleGate(t('td.battleReady'));sendPrepared(true);scheduleBattleStart();}
      },
    });
    updateHud(simulation.state,true);
    if(!resumedBattle){showBanner(t('td.mapBanner',{map:MAPS[selectedMap].name,lanes:MAPS[selectedMap].paths.length}));showToast(t('td.bankToast',{title:response.set.title}),'success');}
  }catch(error){
    if(controller.signal.aborted)return;
    console.error('[tower-defense] unable to start campaign',error);window.__towerDefense.lastError=error.message;
    diagnostic('start-failed',{status:error.status||0});hideBattleGate();
    showToast(error.message,'error');$('deploymentStatus').textContent=t('td.retryDeployHint');showScreen('menuScreen');
  }finally{
    if(deploymentAbort===controller){
      deploymentAbort=null;
      button.disabled=!selectedMap;
      button.classList.toggle('classroom-wait',button.disabled);
      button.querySelector('span').textContent=t(preview?'td.previewThisMap':'td.retryDeploy');
    }
  }
}

function teardownGame(){
  battleStarted=false;
  networkWasPaused=null;
  clearTimeout(startTimer);battleRuntime?.close();battleRuntime=null;hideBattleGate();
  closeQuestion();
  clearTimeout(joinRetryTimer);
  $('battleReconnect').hidden=true;
  $('questionPanel').classList.remove('open');$('endModal').classList.remove('open');$('towerPanel').classList.remove('open');
  phaserGame=null;scene=null;simulation=null;selectedTowerId=null;panelSignature='';lastHudSignature='';nextHudUpdate=0;
  audio.stopMusic();
}

function selectBuildTower(id){
  if(!simulation||!scene)return;
  const selecting=scene.placementType===id?null:id;scene.setPlacement(selecting);
  document.querySelectorAll('[data-tower]').forEach(button=>button.classList.toggle('selected',button.dataset.tower===selecting));
  if(selecting){audio.sfx('ui');showToast(t('td.placeHint',{tower:TOWERS[id].name}));}
}

function emitClassroomState(status='playing',force=false){
  if(!socket?.connected||!simulation||!classroomStarted||!scene||Date.now()+serverOffset<(classroom?.startedAt||0))return;
  const now=performance.now();if(!force&&now-lastClassroomStateAt<750)return;lastClassroomStateAt=now;
  const state=simulation.state;
  socket.emit('player:state',{status,wave:state.wave,score:state.score,quizCorrect:state.stats.quizCorrect,quizAnswered:state.stats.quizAnswered});
}

function updateHud(state,force=false){
  const now=performance.now();
  if(!force&&now<nextHudUpdate)return;
  nextHudUpdate=now+80;
  saveBattle();
  const signature=[state.lives,Math.floor(state.gold),state.wave,state.score,Math.floor(state.focus),state.phase,state.paused,state.speed,state.enemies.length,Math.ceil(state.buildCountdown),state.quizKeys,state.answersRequired,state.autoStartWaiting,state.stasisTime.toFixed(1),state.overdriveTime.toFixed(1),...Object.values(state.abilities).map(value=>value.toFixed(1))].join(':');
  if(!force&&signature===lastHudSignature)return;lastHudSignature=signature;
  $('livesValue').textContent=state.lives;$('goldValue').textContent=Math.floor(state.gold);$('waveValue').textContent=state.wave;$('scoreValue').textContent=Math.floor(state.score).toLocaleString('zh-HK');$('focusValue').textContent=Math.floor(state.focus);$('focusFill').style.width=`${state.focus}%`;
  $('pauseBtn').textContent=state.paused?'▶':'Ⅱ';$('speedBtn').textContent=`${state.speed}×`;
  const waveButton=$('nextWaveBtn');
  const quizReady=state.quizKeys>=state.answersRequired,seconds=Math.ceil(state.buildCountdown);
  waveButton.classList.toggle('quiz-required',state.phase==='build'&&!quizReady);
  if(state.phase==='build'){waveButton.disabled=!quizReady;waveButton.querySelector('b').textContent=quizReady?t('td.startWave',{wave:state.wave+1}):t('td.needAnswers',{have:state.quizKeys,need:state.answersRequired});waveButton.querySelector('span').textContent=seconds>0?`${seconds}`:'!';waveButton.querySelector('small').textContent=seconds>0?t('td.autoStartIn'):state.autoStartWaiting?t('td.awaitKeys'):'Space';}
  else if(state.phase==='wave'){waveButton.disabled=true;waveButton.querySelector('b').textContent=t('td.incoming',{count:state.enemies.length+simulation.waveQueue.length});waveButton.querySelector('span').textContent='⚔';}
  else{waveButton.disabled=true;waveButton.querySelector('b').textContent=t(state.phase==='won'?'td.campaignWon':'td.coreLost');}
  const quizButton=$('quizBtn');quizButton.classList.toggle('required',state.phase==='build'&&!quizReady);quizButton.querySelector('small').textContent=quizReady?t('td.quizReady'):t('td.quizNeed',{have:state.quizKeys,need:state.answersRequired});
  document.querySelectorAll('[data-tower]').forEach(button=>button.classList.toggle('unaffordable',state.gold<TOWERS[button.dataset.tower].cost));
  for(const button of document.querySelectorAll('[data-ability]')){
    const id=button.dataset.ability,ability=ABILITIES[id],cooldown=state.abilities[id];
    button.disabled=state.phase!=='wave'||state.focus<ability.cost||cooldown>0;
    button.querySelector('i').style.height=`${Math.min(100,cooldown/ability.cooldown*100)}%`;
    button.querySelector('b').textContent=cooldown>0?`${Math.ceil(cooldown)}s`:ability.cost;
  }
  const tower=state.towers.find(item=>item.id===selectedTowerId);if(tower)renderTowerPanel(tower);
  emitClassroomState(['won','lost'].includes(state.phase)?state.phase:'playing');
}

function renderTowerPanel(tower){
  const panel=$('towerPanel');
  if(!tower){panel.classList.remove('open');panelSignature='';return;}
  const definition=TOWERS[tower.type],stats=towerStats(tower),maxed=tower.level>=definition.levels.length,nextCost=maxed?0:definition.upgradeCosts[tower.level-1];
  const signature=`${tower.id}:${tower.level}`;
  if(signature===panelSignature){
    $('upgradeTowerBtn').disabled=maxed||simulation.state.gold<nextCost;
    const kills=t('td.towerKills',{count:tower.kills});
    const damage=t('td.towerDamage',{total:Math.floor(tower.damage).toLocaleString(locale)});
    if($('towerKills').textContent!==kills)$('towerKills').textContent=kills;
    if($('towerDamage').textContent!==damage)$('towerDamage').textContent=damage;
    return;
  }
  panelSignature=signature;
  const color=`#${definition.color.toString(16).padStart(6,'0')}`,spritePosition=atlasPosition(TOWER_ART.frames[tower.type],TOWER_ART.columns,TOWER_ART.rows);
  panel.style.setProperty('--tower-color',color);panel.classList.add('open');
  panel.innerHTML=`<div class="tower-panel-head"><span class="tower-panel-icon tower-panel-render" style="--sprite-x:${spritePosition.x}%;--sprite-y:${spritePosition.y}%"></span><div><b>${definition.name}</b><small>Lv.${tower.level} · ${stats.name}</small></div><button class="panel-close" id="towerPanelClose">×</button></div><p class="tower-description">${definition.description}</p><div class="tower-stats"><div><span>${t('td.statDamage')}</span><b>${Math.round(stats.damage)}</b></div><div><span>${t('td.statRange')}</span><b>${Math.round(stats.range)}</b></div><div><span>${t('td.statRate')}</span><b>${(1/stats.cooldown).toFixed(1)}/s</b></div></div><label class="target-field">${t('td.targetPriority')}<select id="targetModeSelect">${Object.entries(targetNames).map(([id,name])=>`<option value="${id}" ${tower.targetMode===id?'selected':''}>${name}</option>`).join('')}</select></label><div class="tower-actions"><button class="upgrade-button" id="upgradeTowerBtn" ${maxed||simulation.state.gold<nextCost?'disabled':''}>${maxed?t('td.maxLevel'):t('td.upgradeFor',{cost:nextCost})}</button><button class="sell-button" id="sellTowerBtn">${t('td.sellFor',{value:Math.floor(tower.totalSpent*.7)})}</button></div><div class="tower-record"><span id="towerKills">${t('td.towerKills',{count:tower.kills})}</span><span id="towerDamage">${t('td.towerDamage',{total:Math.floor(tower.damage).toLocaleString(locale)})}</span></div>`;
  $('towerPanelClose').onclick=()=>scene?.selectTower(null);
  $('targetModeSelect').onchange=event=>simulation.setTargetMode(tower.id,event.target.value);
  $('upgradeTowerBtn').onclick=()=>handleActionResult(simulation.upgradeTower(tower.id));
  $('sellTowerBtn').onclick=()=>{const result=simulation.sellTower(tower.id);handleActionResult(result);if(result.ok)scene?.selectTower(null);};
}

function handleActionResult(result){
  if(!result?.ok){showToast(result?.reason||t('td.actionFailed'),'error');return;}
  if(result.refund)showToast(t('td.refunded',{amount:result.refund}),'success');
  if(result.tower?.level>1)renderTowerPanel(result.tower,true);
}

function handleGameEvent(event){
  const soundMap={towerBuilt:'build',towerUpgraded:'upgrade',towerSold:'sell',enemyKilled:'kill',enemyEscaped:'leak',waveStarted:'wave',waveComplete:'waveClear'};
  if(event.type==='shot')playThrottled(TOWERS[event.towerType].attack==='rocket'?'rocket':TOWERS[event.towerType].attack,65);
  else if(event.type==='flame')playThrottled('flame',130);else if(event.type==='frostField')playThrottled('frost',140);else if(event.type==='chain')playThrottled('chain',90);else if(event.type==='beam')playThrottled('beam',100);else if(event.type==='pulse')playThrottled('pulse',180);
  else if(soundMap[event.type])audio.sfx(soundMap[event.type]);
  if(event.type==='waveStarted')showBanner(t('td.waveBanner',{wave:event.wave,entrances:event.entrances,auto:event.auto?t('td.waveAuto'):''}));
  if(event.type==='waveComplete'){showBanner(t('td.waveDone',{wave:event.wave}));showToast(t('td.waveDoneHint'),'success');}
  if(event.type==='quizRequired'){showBanner(t('td.waveWaiting',{wave:event.wave,have:event.quizKeys,need:event.answersRequired}));showToast(t('td.waveWaitingHint',{count:event.answersRequired-event.quizKeys}),'error');}
  if(event.type==='enemyEscaped')showToast(t('td.coreDamaged',{damage:event.damage}),'error');
  if(event.type==='ability')audio.sfx(event.id);
  if(event.type==='ability')document.querySelectorAll('[data-ability]').forEach(button=>button.classList.remove('targeting'));
  if(event.type==='bossPulse')playThrottled('boss',1500);
  if(event.type==='gameOver')finishCampaign(event.won);
}

function playThrottled(name,interval){const now=performance.now();if(now-(lastSoundAt.get(name)||0)<interval)return;lastSoundAt.set(name,now);audio.sfx(name);}
function showBanner(text){const banner=$('waveBanner');banner.textContent=text;banner.classList.remove('show');void banner.offsetWidth;banner.classList.add('show');}
function showToast(message,type=''){const toast=document.createElement('div');toast.className=`toast ${type}`;toast.textContent=message;$('toastStack').append(toast);setTimeout(()=>toast.remove(),2600);}

function beginWave(){if(!simulation)return;const result=simulation.startWave();handleActionResult(result);}
function togglePause(){if(!simulation)return;simulation.togglePause();updateHud(simulation.state,true);audio.sfx('ui');}
function cycleSpeed(){if(!simulation)return;simulation.setSpeed(simulation.state.speed===1?2:simulation.state.speed===2?3:1);updateHud(simulation.state,true);audio.sfx('ui');}

async function quizRequest(operation, body, signal) {
  if (socket?.connected) {
    const started=performance.now();
    try {
      const result=await socketRequest(socket, operation==='question'?'question:next':'question:answer', body, signal, 2200);
      diagnostic('quiz-socket-ok',{durationMs:performance.now()-started});
      return result;
    } catch(error) {
      if(signal.aborted) throw error;
      diagnostic('quiz-socket-failed',{durationMs:performance.now()-started,status:error.status||0});
      if(!error.status)window.BuiNetwork?.checkRoute?.();
      if(error.status&&!error.retryable) throw error;
    }
  }
  const started=performance.now();
  try {
    const result=await api('/'+operation,{method:'POST',body,signal,timeoutMs:4000});
    diagnostic('quiz-http-ok',{durationMs:performance.now()-started});
    return result;
  } catch(error) {
    if(!signal.aborted) diagnostic('quiz-http-failed',{durationMs:performance.now()-started,status:error.status||0});
    throw error;
  }
}

function showQuizError(error,retry) {
  const message=$('questionFeedback');
  message.className='question-feedback wrong';
  const ended=error.status===410||error.status===404||error.status===401||error.status===403;
  message.textContent=ended ? (serverText(error.message)||t('td.connectFailed')) : t('td.quizConnection');
  const button=$('questionRetry');
  button.hidden=ended;
  button.onclick=ended?null:retry;
  $('quizReference').textContent=t('td.quizReference',{code:traceId.slice(0,8)});
}

async function openQuestion() {
  if(!simulation||!questionSessionId||$('questionPanel').classList.contains('open'))return;
  unlockAudio();
  $('questionPanel').classList.add('open');
  audio.focusQuestion(true);
  await loadQuestion();
}

async function loadQuestion() {
  const id=questionSessionId, controller=new AbortController();
  questionRequest?.abort();
  questionRequest=controller;
  $('questionRetry').hidden=true;
  $('questionPrompt').textContent=t('td.quizFetching');
  $('questionSeconds').textContent='–';
  $('questionImage').hidden=true;
  $('questionImage').removeAttribute('src');
  $('questionChoices').replaceChildren();
  $('questionFeedback').textContent='';
  $('quizReference').textContent='';
  try {
    const requestId=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    const {question}=await quizRequest('question',{sessionId:id,requestId},controller.signal);
    if(controller.signal.aborted||id!==questionSessionId)return;
    activeQuestion=question;
    questionDeadline=performance.now()+Math.max(0,question.remainingMs??(question.expiresAt-Date.now()));
    $('questionPrompt').textContent=question.prompt;
    const image=$('questionImage');
    if(question.image){
      image.loading='lazy';
      image.hidden=false;
      image.src=question.image;
    }
    $('questionReward').textContent=t('td.quizReward',{coins:Math.floor(question.baseReward*simulation.quizRules.quizGoldMultiplier)});
    $('questionChoices').innerHTML=question.choices.map((choice,index)=>'<button class="choice-button" data-choice="'+index+'"><span>'+String.fromCharCode(65+index)+'</span>'+escapeHtml(choice)+'</button>').join('');
    $('questionChoices').querySelectorAll('[data-choice]').forEach(button=>button.onclick=()=>answerQuestion(Number(button.dataset.choice)));
    clearInterval(questionTimer);
    questionTimer=setInterval(updateQuestionTimer,100);
    updateQuestionTimer();
  } catch(error) {
    if(controller.signal.aborted)return;
    $('questionPrompt').textContent=t('td.quizUnavailable');
    showQuizError(error,loadQuestion);
  }
}

function updateQuestionTimer() {
  if(!activeQuestion)return;
  const remaining=Math.max(0,questionDeadline-performance.now());
  $('questionSeconds').textContent=Math.ceil(remaining/1000);
  $('questionTimerRing').style.strokeDashoffset=String(107*(1-Math.min(20000,remaining)/20000));
  if(remaining<=0&&!answering)answerQuestion(-1);
}

async function answerQuestion(index) {
  if(answering||!activeQuestion)return;
  const controller=new AbortController();
  questionRequest=controller;
  pendingAnswer??=index;
  answering=true;
  $('questionClose').disabled=true;
  clearInterval(questionTimer);
  $('questionRetry').hidden=true;
  $('quizReference').textContent='';
  const choices=$('questionChoices').querySelectorAll('[data-choice]');
  choices.forEach(button=>button.disabled=true);
  saveBattle(true);
  try {
    const data=await quizRequest('answer',{sessionId:questionSessionId,token:activeQuestion.token,answerIndex:pendingAnswer},controller.signal);
    if(controller.signal.aborted)return;
    choices.forEach((button,i)=>{
      if(i===data.correctIndex)button.classList.add('correct');
      else if(i===pendingAnswer)button.classList.add('wrong');
    });
    const feedback=$('questionFeedback');
    feedback.className='question-feedback '+(data.correct?'correct':'wrong');
    const granted=simulation.grantQuizReward(data);
    activeQuestion=null;pendingAnswer=null;saveBattle(true);
    if(data.correct){
      profile.totalCorrect++;
      saveProfile();
      feedback.textContent=t('td.quizCorrect',{coins:granted,have:simulation.state.quizKeys,need:simulation.state.answersRequired});
      $('quizStreak').textContent=data.streak>1?t('td.quizStreak',{count:data.streak}):'';
    }else{
      feedback.textContent=t(data.timedOut?'td.quizTimeout':'td.quizWrong');
      $('quizStreak').textContent='';
    }
    audio.sfx(data.correct?'correct':'wrong');
    questionCloseTimer=setTimeout(closeQuestion,1250);
  }catch(error){
    if(controller.signal.aborted)return;
    answering=false;
    $('questionClose').disabled=false;
    if(error.status===409){
      activeQuestion=null;
      pendingAnswer=null;
      await loadQuestion();
      return;
    }
    showQuizError(error,()=>answerQuestion(pendingAnswer));
  }
}

function closeQuestion() {
  audio.focusQuestion(false);
  // A sent answer can already be committed. Keep its retry available until it
  // resolves, or the pupil explicitly leaves this question.
  questionRequest?.abort();
  questionRequest=null;
  clearTimeout(questionCloseTimer);
  clearInterval(questionTimer);
  questionTimer=null;
  activeQuestion=null;
  pendingAnswer=null;
  answering=false;
  $('questionClose').disabled=false;
  const image=$('questionImage');
  image.hidden=true;
  image.removeAttribute('src');
  $('questionPanel').classList.remove('open');
}

function useAbility(id){
  if(!simulation||!scene)return;
  if(id==='meteor'){
    if(simulation.state.focus<ABILITIES[id].cost||simulation.state.abilities[id]>0)return;
    scene.setAbilityTarget(scene.abilityTarget===id?null:id);document.querySelectorAll('[data-ability]').forEach(button=>button.classList.toggle('targeting',button.dataset.ability===scene.abilityTarget));if(scene.abilityTarget)showToast(t('td.abilityAim'));
  }else handleActionResult(simulation.useAbility(id));
}

function finishCampaign(won){
  audio.sfx(won?'win':'lose');const state=simulation.state,map=MAPS[state.mapId];
  if(won){if(!profile.completed.includes(map.id))profile.completed.push(map.id);const next=mapOrder[mapOrder.indexOf(map.id)+1];if(next&&!profile.unlocked.includes(next))profile.unlocked.push(next);}
  const scoreKey=`${state.mapId}:${state.difficulty}`;profile.bestScores[scoreKey]=Math.max(profile.bestScores[scoreKey]||0,state.score);saveProfile();
  $('endSeal').textContent=won?'◇':'◆';$('endSeal').style.filter=won?'none':'hue-rotate(140deg) saturate(1.4)';$('endEyebrow').textContent=t(won?'td.campaignWon':'td.endEyebrowLost');$('endTitle').textContent=t(won?'td.endTitleWon':'td.endTitleLost');$('endDescription').textContent=won?t('td.endWonBody',{map:map.name}):t('td.endLostBody',{wave:state.wave});
  $('resultStats').innerHTML=`<div><b>${state.score.toLocaleString(locale)}</b><span>${t('td.resultScore')}</span></div><div><b>${state.stats.kills}</b><span>${t('td.resultKills')}</span></div><div><b>${state.stats.quizCorrect}/${state.stats.quizAnswered}</b><span>${t('td.resultQuiz')}</span></div><div><b>${Math.floor(state.stats.damage).toLocaleString(locale)}</b><span>${t('td.resultDamage')}</span></div>`;
  emitClassroomState(won?'won':'lost',true);saveBattle(true);
  $('endModal').classList.add('open');
}

function returnToCampaign(){
  clearBattle();
  cancelDeployment();
  teardownGame();
  if(!preview){location.href='/';return;}
  showScreen('menuScreen');renderMenu();
}

function leaveClassroom(message){
  pendingRoom=null;joining=false;joinAttempt=0;
  ++joinGeneration;++mapSelectionRequest;clearTimeout(joinRetryTimer);
  clearBattle();if(!preview)rememberRoom(null);
  classroomStarted=false;classroom=null;selectedMap=null;lastSelectedMap=null;
  cancelDeployment();teardownGame();showScreen('joinScreen');
  $('joinError').textContent=message;
  beginRoomDiscovery();
}

function bindUi(){
  document.getElementById('questionClose').onclick=closeQuestion;
  $('battleReconnect').onclick=()=>{
    if(socket?.connected&&classroom)void joinRoom(classroom.code);
    else socket?.connect();
  };
  $('startCampaignBtn').addEventListener('click',startCampaign);$('nextWaveBtn').addEventListener('click',beginWave);$('pauseBtn').addEventListener('click',togglePause);$('speedBtn').addEventListener('click',cycleSpeed);$('quizBtn').addEventListener('click',openQuestion);$('helpBtn').addEventListener('click',()=>{modalWasPaused=!!simulation?.state.paused;$('helpModal').classList.add('open');simulation?.togglePause(true);});
  $('exitBtn').addEventListener('click',()=>{if(confirm(t('td.confirmExit')))returnToCampaign();});
  $('retryBtn').addEventListener('click',()=>{selectedMap=simulation.state.mapId;startCampaign();});$('campaignBtn').addEventListener('click',returnToCampaign);
  document.querySelectorAll('[data-close-modal]').forEach(button=>button.addEventListener('click',()=>{const modal=$(button.dataset.closeModal);modal.classList.remove('open');if(simulation&&!modalWasPaused)simulation.togglePause(false);}));
  document.querySelectorAll('[data-ability]').forEach(button=>button.addEventListener('click',()=>useAbility(button.dataset.ability)));
  $('gameCanvas').addEventListener('dragover',event=>{
    if(!scene?.placementType)return;event.preventDefault();
    if(event.dataTransfer)event.dataTransfer.dropEffect='copy';
    const point=clientToWorld(event.clientX,event.clientY);scene.setPlacementPointer(point?.x||0,point?.y||0,!!point);
  });
  $('gameCanvas').addEventListener('drop',event=>{
    if(!scene?.placementType)return;event.preventDefault();
    const point=clientToWorld(event.clientX,event.clientY);
    if(point){scene.setPlacementPointer(point.x,point.y,true);scene.handleWorldClick(point.x,point.y);}
  });
  const toggleAudio=()=>{unlockAudio();const muted=audio.toggle();$('audioBtn').textContent=$('menuAudioBtn').textContent=muted?'×':'♪';};$('audioBtn').addEventListener('click',toggleAudio);$('menuAudioBtn').addEventListener('click',toggleAudio);
  for(const type of ['click','touchend','keydown'])document.addEventListener(type,()=>{if(audio.context?.state!=='running')unlockAudio();},{capture:true,passive:true});
  document.addEventListener('keydown',event=>{
    if(!$('gameScreen').classList.contains('active')||(!preview&&!battleStarted))return;
    if($('questionPanel').classList.contains('open')){const index=['a','b','c','d'].indexOf(event.key.toLowerCase());if(index>=0)answerQuestion(index);return;}
    if(event.key>='1'&&event.key<='6')selectBuildTower(towerOrder[Number(event.key)-1]);
    else if(event.code==='Space'){event.preventDefault();beginWave();}
    else if(event.key.toLowerCase()==='q')openQuestion();
    else if(event.key.toLowerCase()==='p')togglePause();
    else if(event.key.toLowerCase()==='f')cycleSpeed();
    else if(event.key==='Escape'){scene?.setPlacement(null);scene?.setAbilityTarget(null);scene?.selectTower(null);document.querySelectorAll('[data-tower],[data-ability]').forEach(button=>button.classList.remove('selected','targeting'));}
  });
  // buio:leaving comes just before the page reopens on the backup address.
  for(const [target,type] of [[window,'buio:leaving'],[window,'pagehide'],[document,'visibilitychange']])target.addEventListener(type,()=>saveBattle(true));
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden) { if (roomsTimer) void loadRooms(); return; }
    if(!document.hidden||!simulation||!$('gameScreen').classList.contains('active')||['won','lost'].includes(simulation.state.phase))return;
    if(!simulation.state.paused){simulation.togglePause(true);updateHud(simulation.state,true);showToast(t('td.autoPaused'));}
  });
}

if(socket){
  socket.on('connect',()=>{flushDiagnostics();const code=pendingRoom||classroom?.code;if(code)joinRoom(code);});
  // A battle rarely makes other requests, so nothing else would notice that the
  // whole connection is stuck and offer the backup (shared/loading.js).
  socket.on('connect_error',()=>window.BuiNetwork?.checkRoute?.());
  socket.on('disconnect',()=>{
    window.BuiNetwork?.checkRoute?.();
    joining=false;++joinGeneration;++mapSelectionRequest;clearTimeout(joinRetryTimer);
    if(!simulation||classroom?.phase==='ended')return;
    networkWasPaused??=simulation.state.paused;
    clearTimeout(startTimer);simulation.togglePause(true);showBattleGate(t('td.reconnectingBattle'));
    $('battleReconnect').hidden=false;
  });
  socket.on('classroom:start',payload=>{
    classroomStarted=true;if(classroom){classroom.phase='playing';classroom.startedAt=payload.startedAt;}
    if(selectedMap){if(!simulation)startCampaign();else scheduleBattleStart();}else $('deploymentStatus').textContent=t('td.startedPickNow');
  });
  socket.on('classroom:ended',()=>{
    closeQuestion();
    clearTimeout(startTimer);hideBattleGate();
    battleRuntime?.close();battleRuntime=null;scene=null;
    classroomStarted=false;if(classroom)classroom.phase='ended';cancelDeployment();clearBattle();
    if(!simulation){location.href='/';return;}
    simulation.togglePause(true);emitClassroomState(simulation.state.phase==='won'?'won':'playing',true);
    $('endEyebrow').textContent=t('td.classEnded');$('endTitle').textContent=t('td.classEndedTitle');$('endDescription').textContent=t('td.classEndedBody');
    $('endModal').classList.add('open');
  });
  socket.on('classroom:closed',({message})=>leaveClassroom(serverText(message)||t('td.roomClosed')));
}

renderMenu();renderTowerDock();bindUi();
if(preview){
  showScreen('menuScreen');$('retryBtn').hidden=false;
}else{
  $('retryBtn').hidden=true;
  if(autoJoinRoom)joinRoom(autoJoinRoom);
  else beginRoomDiscovery();
}
window.__towerDefense={
  get simulation(){return simulation;},
  get scene(){return scene;},
  get audioState(){return {contextState:audio.context?.state||'unavailable',muted:audio.muted,musicActive:!!audio.musicTimer};},
  startCampaign,openQuestion,profile,preview,classroomPreview,get classroom(){return classroom;},selectBattlefield,
  get diagnostics(){return diagnostics;},get runtime(){return battleRuntime;},
};
