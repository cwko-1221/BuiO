const $=id=>document.getElementById(id);
const launchParams=new URLSearchParams(location.search);
const preview=location.pathname.endsWith('/preview');
const socket=io('/tower-defense',{auth:{preview},tryAllTransports:true});
const fromHub=launchParams.get('hub')==='1';
const hubUrl=preview?'/games/preview?role=teacher':'/games';
const previewHeaders=preview?{'x-buio-preview':'1'}:{};
const requestId=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(18)),byte=>byte.toString(16).padStart(2,'0')).join('');
const pageId=requestId();
const roomStorageKey='buio-tower-defense-room:'+JSON.stringify([location.pathname,fromHub,launchParams.get('setId')]);
const openingStorageKey=roomStorageKey+':opening';
const resumeKeyPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const { t, server: serverText, locale, lang } = window.BuiI18n;
const mapNames={starport:t('td.map.starport.name'),moonwood:t('td.map.moonwood.name'),embercore:t('td.map.embercore.name')};
const statusNames={choosing:t('td.statusChoosing'),ready:t('td.statusReady'),deploying:t('td.statusDeploying'),playing:t('td.statusPlaying'),won:t('td.statusWon'),lost:t('td.statusLost')};
let selectedSet=null,room=null,latestRoster=[];
let resumeKey=null,attached=false,resumeTimer=null,actionPending=null;
let pendingCreate=null,createSending=false,createTimer=null,createDeadline=null;
let setsLoaded=false,setsLoading=false;
const hostResumeMessage=lang==='en-US'?'The classroom is being controlled from another tab.':'課堂已由另一個分頁接手。';

function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));}
function show(id){document.querySelectorAll('.teacher-screen').forEach(screen=>screen.classList.toggle('active',screen.id===id));}

function savedRoom() {
  if (preview) return null;
  try {
    const saved=JSON.parse(sessionStorage.getItem(roomStorageKey));
    if (typeof saved?.code!=='string'||!/^\d{6}$/.test(saved.code)
      ||typeof saved.resumeKey!=='string'||!resumeKeyPattern.test(saved.resumeKey)
      ||typeof saved.setTitle!=='string'||!Number.isSafeInteger(saved.questionCount)||saved.questionCount<1
      ||!['lobby','playing'].includes(saved.phase)) return null;
    return saved;
  } catch { return null; }
}

function rememberRoom() {
  if (preview) return;
  try {
    if (room&&resumeKey) sessionStorage.setItem(roomStorageKey,JSON.stringify({...room,resumeKey}));
    else sessionStorage.removeItem(roomStorageKey);
  } catch { /* This page still holds the live room state. */ }
}

function savedOpening() {
  if (preview) return null;
  try {
    const saved=JSON.parse(sessionStorage.getItem(openingStorageKey));
    if (typeof saved?.requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(saved.requestId)
      ||typeof saved.setId!=='string'||!saved.setId||!Number.isSafeInteger(saved.expiresAt)
      ||saved.expiresAt<=Date.now()||saved.expiresAt>Date.now()+55_000) return null;
    return saved;
  } catch { return null; }
}

function rememberOpening() {
  if (preview) return;
  try {
    if (pendingCreate) sessionStorage.setItem(openingStorageKey,JSON.stringify(pendingCreate));
    else sessionStorage.removeItem(openingStorageKey);
  } catch { /* A blocked store does not stop the current opening. */ }
}

function updateHostControls() {
  const available=attached&&socket.connected&&!actionPending;
  $('closeClassroomBtn').disabled=!available;
  $('endClassroomBtn').disabled=!available;
  if ($('teacherLobby').classList.contains('active')) renderLobbyRoster();
  if (room?.phase==='playing') {
    const summary=t('td.liveSummary',{code:room.code,title:room.setTitle});
    $('liveSummary').textContent=attached?summary:summary+' · '+t('td.reconnectingBattle');
  }
}

function showRoom(state, owned = true) {
  const {code,setTitle,questionCount,phase,players}=state;
  room={code,setTitle,questionCount,phase};
  resumeKey=state.resumeKey||null;
  latestRoster=players||[];
  attached=owned;
  actionPending=null;
  $('roomCode').textContent=code;
  $('roomSummary').textContent=t('td.roomSummary',{title:setTitle,count:questionCount});
  $('teacherLobbyTitle').textContent=t('td.lobbyTitle');
  $('lobbyError').textContent=owned?'':t('td.reconnectingBattle');
  document.documentElement.classList.remove('hub-launch');
  show(phase==='playing'?'teacherLive':'teacherLobby');
  if (phase==='playing') renderLiveRoster();
  if (owned) rememberRoom();
  updateHostControls();
}

function clearRoom() {
  clearTimeout(resumeTimer);
  room=null;
  resumeKey=null;
  latestRoster=[];
  attached=false;
  actionPending=null;
  rememberRoom();
  updateHostControls();
}

function roomUnavailable(message) {
  clearRoom();
  if (fromHub) {
    document.documentElement.classList.remove('hub-launch');
    $('teacherLobbyTitle').textContent=message;
    $('roomSummary').textContent='';
    $('roomCode').textContent='------';
    $('lobbyError').textContent=t('td.createFailedHint');
    show('teacherLobby');
    updateHostControls();
  } else {
    $('teacherError').textContent=message;
    showSetup();
  }
}

function resumeRoom(target, connectionId, deadline = performance.now()+55_000, attempt = 0) {
  if (!socket.connected || socket.id!==connectionId || room!==target) return;
  if (!resumeKey) { roomUnavailable(t('td.roomClosed')); return; }
  socket.timeout(5000).emit('host:resume',{code:target.code,resumeKey,pageId},(error,response)=>{
    if (socket.id!==connectionId || room!==target) return;
    if (response?.ok) { showRoom(response); return; }
    if ((error||response?.code==='HOST_ACTIVE')&&performance.now()<deadline) {
      const wait=Math.min(3500,600*2**Math.min(attempt,3),deadline-performance.now());
      resumeTimer=setTimeout(()=>resumeRoom(target,connectionId,deadline,attempt+1),Math.max(0,wait));
      return;
    }
    roomUnavailable(response?.code==='HOST_ACTIVE'?hostResumeMessage:t('td.roomClosed'));
  });
}

function showSetup() {
  show('teacherSetup');
  if (!setsLoaded) void loadSets();
}

async function loadSets(){
  if (setsLoaded||setsLoading) return;
  setsLoading=true;
  const list=$('teacherSetList');
  try{
    const response=await fetch('/api/tower-defense/sets',{credentials:'include',headers:previewHeaders});
    const data=await response.json();if(!response.ok||!data.success)throw new Error(data.message||t('td.setsFailed'));
    list.innerHTML=data.sets.map(set=>`<button class="teacher-set" data-set="${escapeHtml(set.id)}"><span class="set-glyph">?</span><span><b>${escapeHtml(set.title)}</b><small>${escapeHtml(t('td.setMeta',{count:set.questionCount,builtin:set.builtin?t('td.builtinSuffix'):''}))}</small></span><i>${escapeHtml(t('td.select'))}</i></button>`).join('');
    document.querySelectorAll('[data-set]').forEach((button,index)=>button.addEventListener('click',()=>{
      selectedSet=data.sets[index];document.querySelectorAll('[data-set]').forEach(item=>item.classList.toggle('selected',item===button));
      $('createClassroomBtn').disabled=!!pendingCreate;$('createClassroomBtn').querySelector('small').textContent=t('td.usingBank',{title:selectedSet.title});
    }));
    setsLoaded=true;
  }catch(error){window.BuiLoading.recover(error,loadSets,list);}
  finally{setsLoading=false;}
}

function finishCreate(response) {
  pendingCreate=null;
  createSending=false;
  clearTimeout(createTimer);
  clearTimeout(createDeadline);
  rememberOpening();
  $('createClassroomBtn').disabled=!selectedSet;
  if (response?.ok) { showRoom(response); return; }
  const message=serverText(response?.message)||t('td.createFailed');
  $('teacherError').textContent=message;
  if(fromHub){
    document.documentElement.classList.remove('hub-launch');
    $('teacherLobbyTitle').textContent=t('td.createFailedTitle');
    $('roomSummary').textContent=message;
    $('lobbyError').textContent=t('td.createFailedHint');
    show('teacherLobby');
    updateHostControls();
  }
}

function sendCreate(attempt=0) {
  if (!pendingCreate||createSending||!socket.connected) return;
  if (Date.now()>=pendingCreate.expiresAt) { finishCreate(); return; }
  clearTimeout(createTimer);
  const command=pendingCreate, connectionId=socket.id;
  createSending=true;
  socket.timeout(6000).emit('host:create',{setId:command.setId,requestId:command.requestId,pageId},(error,response)=>{
    if (pendingCreate!==command||socket.id!==connectionId) return;
    createSending=false;
    if (error||['HOST_ACTIVE','CREATING'].includes(response?.code)) {
      if (Date.now()<command.expiresAt) {
        const delay=Math.min(3500,600*2**Math.min(attempt,3));
        createTimer=setTimeout(()=>sendCreate(attempt+1),delay);
        return;
      }
    }
    finishCreate(response);
  });
}

function queueCreate(command) {
  pendingCreate=command;
  rememberOpening();
  $('teacherError').textContent='';
  $('createClassroomBtn').disabled=true;
  createDeadline=setTimeout(()=>finishCreate(),Math.max(0,command.expiresAt-Date.now()));
  if (socket.connected) sendCreate();
  else socket.connect();
}

function createClassroom(){
  if(!selectedSet||pendingCreate||room)return;
  queueCreate({setId:selectedSet.id,requestId:requestId(),expiresAt:Date.now()+55_000});
}
$('createClassroomBtn').addEventListener('click',createClassroom);

function renderLobbyRoster(){
  const connected=latestRoster.filter(player=>player.connected),ready=connected.filter(player=>player.mapId&&player.prepared);
  $('readyCount').textContent=t('td.readyCount',{ready:ready.length,total:latestRoster.length});
  $('startClassroomBtn').disabled=!attached||!socket.connected||!!actionPending||!connected.length||ready.length!==latestRoster.length;
  $('startClassroomBtn').querySelector('small').textContent=!latestRoster.length?t('td.startHintWaiting'):ready.length===latestRoster.length?t('td.startHintAllReady'):t('td.startHintPending',{count:latestRoster.length-ready.length});
  $('teacherRoster').innerHTML=latestRoster.length?latestRoster.map(player=>playerCard(player,false)).join(''):`<div class="room-empty"><i></i>${escapeHtml(t('td.waitingStudents'))}</div>`;
}

function playerCard(player,live){
  const map=player.mapId?mapNames[player.mapId]:t('td.noMapYet');
  return `<article class="teacher-player ${player.connected?'':'offline'}"><span class="player-avatar">${escapeHtml(player.name).slice(0,1)}</span><div class="player-main"><b>${escapeHtml(player.name)}</b><small>${escapeHtml(map)}</small></div><span class="player-status ${live&&!player.connected?'':escapeHtml(player.status)}">${escapeHtml(live&&!player.connected?t('td.statusOffline'):statusNames[player.status]||t('td.statusPending'))}</span>${live?`<div class="player-metrics"><span><small>${escapeHtml(t('td.playerWave'))}</small><b>${player.wave}/15</b></span><span><small>${escapeHtml(t('td.playerScore'))}</small><b>${Number(player.score).toLocaleString(locale)}</b></span><span><small>${escapeHtml(t('td.playerQuiz'))}</small><b>${player.quizCorrect}/${player.quizAnswered}</b></span></div>`:''}</article>`;
}

function renderLiveRoster(){
  const sorted=[...latestRoster].sort((a,b)=>(b.score-a.score)||(b.wave-a.wave));
  $('livePlayerCount').textContent=t('td.guardianCount',{count:sorted.filter(player=>player.connected).length});
  $('teacherLiveRoster').innerHTML=sorted.map(player=>playerCard(player,true)).join('')||`<div class="room-empty">${escapeHtml(t('td.awaitingLive'))}</div>`;
}

socket.on('classroom:roster', players => {
  if (!room) return;
  latestRoster = players;
  if ($('teacherLobby').classList.contains('active')) renderLobbyRoster();
  if ($('teacherLive').classList.contains('active')) renderLiveRoster();
});

function performHostAction(action, onSuccess) {
  if (!attached || !socket.connected || !room || actionPending) return;
  const target=room, connectionId=socket.id;
  actionPending=action;
  updateHostControls();
  socket.timeout(5000).emit('host:'+action,(error,response)=>{
    if (room!==target || socket.id!==connectionId) return;
    actionPending=null;
    updateHostControls();
    if (!error && response?.ok) onSuccess(response);
    else if (action==='start') $('lobbyError').textContent=serverText(response?.message)||t('td.startFailed');
  });
}

function showPlaying() {
  if (!room) return;
  room.phase='playing';
  actionPending=null;
  rememberRoom();
  renderLiveRoster();
  show('teacherLive');
  updateHostControls();
}

$('startClassroomBtn').addEventListener('click',()=>{
  $('lobbyError').textContent='';
  performHostAction('start',showPlaying);
});

function leaveAfterClose() {
  clearRoom();
  if (fromHub) location.href=hubUrl;
  else showSetup();
}

$('closeClassroomBtn').addEventListener('click',()=>{if(room&&confirm(t('td.confirmClose')))performHostAction('close',leaveAfterClose);});
$('endClassroomBtn').addEventListener('click',()=>{if(room&&confirm(t('td.confirmEnd')))performHostAction('end',response=>showResults(response.results||[]));});
socket.on('classroom:start',showPlaying);
socket.on('classroom:ended',({results})=>{if(room)showResults(results||[]);});
socket.on('classroom:closed',({message})=>{
  if (!room) return;
  if (actionPending==='close') leaveAfterClose();
  else roomUnavailable(serverText(message)||t('td.roomClosed'));
});
socket.on('host:replaced',({code})=>{if(room?.code===code)roomUnavailable(hostResumeMessage);});
socket.on('connect_error',()=>window.BuiNetwork?.checkRoute?.());
socket.on('disconnect',()=>{
  window.BuiNetwork?.checkRoute?.(); // a stuck connection offers the backup
  createSending=false;
  clearTimeout(createTimer);
  if (!room) return;
  attached=false;
  actionPending=null;
  clearTimeout(resumeTimer);
  $('lobbyError').textContent=t('td.reconnectingBattle');
  updateHostControls();
});
socket.on('connect',()=>{
  if(room&&!attached)resumeRoom(room,socket.id);
  else if(pendingCreate)sendCreate();
});

function showResults(results){
  clearRoom();
  const sorted=[...results].sort((a,b)=>b.score-a.score);
  $('teacherResultsList').innerHTML=sorted.map(player=>`<article><span>${sorted.findIndex(other=>other.score===player.score)+1}</span><div><b>${escapeHtml(player.name)}</b><small>${escapeHtml(mapNames[player.mapId]||t('td.noMapPicked'))} · ${escapeHtml(['won','lost'].includes(player.status)?statusNames[player.status]:t('td.statusEnded'))}</small></div><strong>${escapeHtml(t('td.scoreSuffix',{score:Number(player.score).toLocaleString(locale)}))}</strong><em>${escapeHtml(t('td.quizSuffix',{correct:player.quizCorrect,answered:player.quizAnswered}))}</em></article>`).join('')||`<div class="room-empty">${escapeHtml(t('td.noResults'))}</div>`;
  show('teacherResults');
}

$('newClassroomBtn').addEventListener('click',()=>{if(fromHub){location.href=hubUrl;return;}selectedSet=null;document.querySelectorAll('[data-set]').forEach(item=>item.classList.remove('selected'));$('createClassroomBtn').disabled=true;showSetup();});

function init(){
  updateHostControls();
  const saved=savedRoom();
  if(saved){
    showRoom(saved,false);
    if(socket.connected)resumeRoom(room,socket.id);
    return;
  }
  const opening=savedOpening();
  if(opening){
    if(!fromHub)void loadSets();
    queueCreate(opening);
    return;
  }
  if(launchParams.get('autocreate')==='1'&&launchParams.get('setId')){
    selectedSet={id:launchParams.get('setId'),title:t('td.classBank')};
    $('createClassroomBtn').disabled=false;
    createClassroom();
  }else showSetup();
}
init();
window.__towerDefenseTeacher={get room(){return room;},get roster(){return latestRoster;}};
