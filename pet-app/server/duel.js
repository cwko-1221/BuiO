'use strict';
const {randomUUID,randomBytes}=require('node:crypto');
const {setTimeout: pause}=require('node:timers/promises');
const repo=require('../repositories/brawl-duel.repo');
const ranking=require('../repositories/brawl-ranking.repo');
const accessLocks=require('../repositories/access-lock.repo');
const config=require('../../config');
const {presenceView}=require('./duel-presence.cjs');
const rules=Promise.all([import('../lib/brawl/catalog.mjs'),import('../lib/brawl/simulation.mjs'),import('../lib/brawl/duel-frame-wire.mjs')]);
const fail=(message,status=409)=>{throw Object.assign(new Error(message),{status});};
const terminal=s=>['finished','cancelled'].includes(s.status);
const actionBits=16|32|128|256;
const displayPeriod=1000/30;
module.exports=function register(io,options={}){
  const ns=io.of('/pet-brawl'),members=new Map(),invites=new Map(),reserved=new Map(),rooms=new Map(),inviteKeys=new Map(),lastInvite=new Map();
  const now=options.now||Date.now,inviteMs=options.inviteMs||60000,prepareMs=options.prepareMs||30000,reconnectMs=options.reconnectMs||20000,countdownMs=options.countdownMs??3000;
  let catalog, sim, wire, recovery, recoveryTimer, nextRecoveryAt = 0, recoveryDelay = 1000;
  const lifecycle = new AbortController();
  function ready() {
    if (sim) return Promise.resolve();
    if (!recovery) {
      recovery = (async () => {
        const wait = nextRecoveryAt - Date.now();
        if (wait > 0) await pause(wait, undefined, { ref: false, signal: lifecycle.signal });
        const [modules] = await Promise.all([rules, repo.recover()]);
        [catalog, sim, wire] = modules;
      })().catch(error => {
        nextRecoveryAt = Date.now() + recoveryDelay;
        recoveryDelay = Math.min(recoveryDelay * 2, 30000);
        recovery = undefined;
        throw error;
      });
    }
    return recovery;
  }
  function warmup() {
    const attempt = ready();
    void attempt.catch(error => {
      if (lifecycle.signal.aborted) return;
      console.error('[pet-duel] interrupted-match recovery failed:', error.code || error.name);
      recoveryTimer = setTimeout(warmup, Math.max(0, nextRecoveryAt - Date.now()));
      recoveryTimer.unref();
    });
    return attempt;
  }
  const startup = warmup();
  const all=id=>[...members.values()].filter(m=>m.profile.id===id);
  const online=id=>all(id).some(m=>m.active&&!m.locked&&now()-m.seenAt<25000);
  const available=id=>online(id)&&!all(id).some(m=>m.busy)&&![...rooms.values()].some(r=>!terminal(r.meta)&&r.meta.players.some(p=>p.id===id));
  const studentRoom=id=>'student:'+id;
  const compactFrameRoom = id => 'duel-frames-v1:' + id;
  const send=(id,event,payload)=>ns.to(studentRoom(id)).emit(event,payload);
  const currentPresence=()=>presenceView(members,rooms,reserved,now(),ranking.quote);
  function publicPeers(id){return currentPresence().peersFor(id);}
  const peerSnapshots=new Map();
  let presenceSignature;
  function presence(){const view=currentPresence();if(view.signature===presenceSignature)return;presenceSignature=view.signature;for(const id of peerSnapshots.keys())if(!view.ids.has(id))peerSnapshots.delete(id);for(const id of view.ids){const payload={peers:view.peersFor(id),fee:repo.FEE},signature=JSON.stringify(payload);if(peerSnapshots.get(id)!==signature){peerSnapshots.set(id,signature);send(id,'duel:peers',payload);}}}
  function noticeInvite(inv){for(const id of [inv.from.id,inv.to.id])send(id,'duel:invitation',inv);}
  function closeInvite(inv,status,message){if(inv.status!=='pending')return;inv.status=status;inv.message=message;inv.closedAt=now();for(const id of [inv.from.id,inv.to.id])if(reserved.get(id)===inv.id)reserved.delete(id);noticeInvite(inv);presence();}
  function info(r,id){return {match:r.meta,playerIndex:r.meta.players.findIndex(p=>p.id===id),phase:r.phase,startAt:r.startAt||0,state:r.state};}
  function announceMatch(r){for(const p of r.meta.players)send(p.id,'duel:match',info(r,p.id));}
  const accountRemoved=({id,match})=>{const r=match&&rooms.get(match.id);if(r){r.meta=match;r.phase='cancelled';for(const p of match.players)send(p.id,'duel:result',{match,winnerIndex:null,refunded:true});}for(const m of all(id))m.socket.disconnect(true);presence();};repo.events.on('accountRemoved',accountRemoved);
  const frame=r=>({matchId:r.meta.id,frameSeq:r.frameSeq,phase:r.phase,startAt:r.startAt||0,reconnectUntil:r.reconnectUntil||0,state:r.state});
  function broadcast(r, volatile = false) {
    r.frameSeq++;
    const data = { ...frame(r), events: r.events.splice(0) };
    r.broadcastAt = now();
    const ids = r.meta.players.map(player => player.id);
    const compact = ids.map(compactFrameRoom);
    const audience = ids.map(studentRoom);
    const count = room => ns.adapter.rooms.get(room)?.size || 0;
    if (audience.some((room, index) => count(room) > count(compact[index]))) {
      const legacy = ns.to(audience).except(compact);
      (volatile ? legacy.volatile : legacy).emit('duel:frame', data);
    }
    if (compact.some(count)) {
      const target = ns.to(compact);
      (volatile ? target.volatile : target).emit('duel:frame:v1', wire.encodeDuelFrame(data));
    }
  }
  async function finish(r,reason,winnerIndex=null,refund=false){if(r.finishing||terminal(r.meta))return;r.finishing=true;r.phase='settling';broadcast(r);
    try{r.meta=await repo.finalize(r.meta.id,{status:refund?'cancelled':'finished',reason,winnerIndex,finishedAt:new Date(now()).toISOString(),ticks:r.state.tick},refund);r.phase=r.meta.status;for(const rank of r.meta.rankResults||[])for(const m of all(rank.studentId))m.profile.rank=rank;for(const p of r.meta.players)send(p.id,'duel:result',{match:r.meta,winnerIndex,refunded:!!r.meta.refunded});presence();}
    catch(e){r.finishing=false;r.finishRetry={reason,winnerIndex,refund};r.retryAt=now()+1000;console.error('[pet-duel] could not settle match:',e.message);}
  }
  let accessRefreshing=false,accessAgain=false;
  async function refreshAccess(){
    if(accessRefreshing){accessAgain=true;return;}accessRefreshing=true;
    try{
      const ids=[...new Set([...members.values()].filter(m=>m.active&&now()-m.seenAt<25000).map(m=>m.profile.id).concat([...rooms.values()].filter(r=>!terminal(r.meta)).flatMap(r=>r.meta.players.map(p=>p.id))))];
      if(!ids.length)return;
      const statuses=await accessLocks.studentStatuses(ids);
      for(const [id,access] of statuses){for(const m of all(id)){const changed=m.locked!==access.locked;m.locked=access.locked;if(changed)send(id,'pet:access',access);}
        if(access.locked){const inv=invites.get(reserved.get(id));if(inv?.status==='pending')closeInvite(inv,'cancelled','老師已鎖定寵物樂園，邀請已取消。雙方均未扣款。');}}
      for(const r of rooms.values())if(!terminal(r.meta)&&r.meta.players.some(p=>statuses.get(p.id)?.locked))await finish(r,'pet_app_locked',null,true);
      presence();
    }catch(e){console.error('[pet-access] could not refresh duel access:',e.message);}
    finally{accessRefreshing=false;if(accessAgain){accessAgain=false;void refreshAccess();}}
  }
  accessLocks.events.on('changed',refreshAccess);
  const accessTimer=setInterval(()=>void refreshAccess(),1000);accessTimer.unref();
  let distributing=false;
  async function distributeRanking() {
    if (distributing) return;
    distributing = true;
    try {
      if (await ranking.distribute()) ns.emit('duel:ranking-changed');
    } catch (error) {
      console.error('[pet-rank] daily rewards failed:', error.code || error.name);
    } finally {
      distributing = false;
    }
  }
  const rankTimer = setInterval(distributeRanking, 60000); rankTimer.unref();
  void distributeRanking();
  ns.use(async (socket, next) => {
    try {
      const origin = socket.request.headers.origin;
      if (origin && new URL(origin).host !== socket.request.headers.host && !config.cors.origins.includes(origin)) {
        fail('請在寵物樂園開啟對戰。', 403);
      }
      const session = socket.request.session;
      if (!session?.studentId || session.role !== 'student') fail('請先以學生帳戶登入。', 401);
      await accessLocks.assertAllowed(session.studentId);
      await ready();
      socket.data.profile = await repo.player(session.studentId, { awardRankRewards: false });
      socket.data.expiresAt = now() + config.session.maxAge;
      next();
    } catch (error) {
      const temporary = !error.status || error.status >= 500;
      const reason = new Error(temporary ? '暫未能接駁同學對戰。' : error.message);
      reason.data = { code: temporary ? 'DUEL_TEMPORARILY_UNAVAILABLE' : error.code, access: error.access };
      next(reason);
    }
  });
  ns.on('connection',socket=>{
    const id=socket.data.profile.id;socket.join(studentRoom(id));
    if (socket.handshake.auth?.duelFrameVersion === 1) socket.join(compactFrameRoom(id));
    const m={socket,profile:socket.data.profile,active:false,busy:false,locked:false,seenAt:now(),inputCount:0,windowAt:now()};members.set(socket.id,m);
    const handle=(event,fn)=>socket.on(event,async(body={},ack)=>{try{if(now()>socket.data.expiresAt)fail('登入已到期，請重新登入。',401);if(['duel:invite','duel:reply','duel:ready'].includes(event))await accessLocks.assertAllowed(id);const value=await fn(body);if(typeof ack==='function')ack({success:true,...value});}catch(e){if(typeof ack==='function')ack({success:false,status:e.status||500,code:e.code,access:e.access,message:e.status?e.message:'對戰暫時未能完成操作，請重試。'});}});
    handle('duel:presence',async body=>{if(typeof body.active!=='boolean'||typeof body.busy!=='boolean')fail('無效的在線狀態。',400);m.active=body.active;m.busy=body.busy;m.seenAt=now();
      if(m.active)await refreshAccess();
      if(body.refresh===true)m.profile=await repo.player(id, { awardRankRewards: false });
      const pending=invites.get(reserved.get(id));if(pending?.status==='pending'&&(!online(id)||m.busy))closeInvite(pending,'cancelled','同學已離線或正在遊戲，邀請已取消。雙方均未扣款。');
      const match=[...rooms.values()].find(r=>!terminal(r.meta)&&r.meta.players.some(p=>p.id===id));let result=null;if(!match&&typeof body.matchId==='string'){const previous=await repo.read(body.matchId);if(previous&&terminal(previous)&&previous.players.some(p=>p.id===id))result={match:previous,winnerIndex:previous.winnerIndex??null,refunded:!!previous.refunded};}presence();return {peers:publicPeers(id),self:{...m.profile,fee:repo.FEE},invitation:pending?.status==='pending'?pending:null,session:match?info(match,id):null,result};});
    handle('duel:invite',async body=>{
      await accessLocks.assertAllowed(body.targetId);
      if(process.env.PET_BRAWL_ENABLED==='0')fail('大亂鬥暫時未開放。',403);
      if(typeof body.key!=='string'||!body.key||body.key.length>120||typeof body.targetId!=='string'||typeof body.petId!=='string'||!catalog.stageById(body.stageId))fail('無效的邀請設定。',400);
      const mode=body.mode===undefined?'friendly':body.mode;if(!['friendly','ranked'].includes(mode))fail('無效的對戰模式。',400);
      const key=id+':'+body.key,existing=invites.get(inviteKeys.get(key));if(existing){if(existing.to.id!==body.targetId||existing.petId!==body.petId||existing.stageId!==body.stageId||existing.mode!==mode)fail('這個識別碼已用於其他邀請。');return {invitation:existing};}
      if(body.targetId===id)fail('請邀請其他同學。',400);
      if(!available(id)||!available(body.targetId)||reserved.has(id)||reserved.has(body.targetId))fail('其中一位同學已離線、正忙或有待回覆的邀請。');
      if(now()-(lastInvite.get(id)||-Infinity)<3000)fail('請稍候再邀請同學。',429);
      // Fetch current pet ownership/balance, not the connection's cached profile.
      const [from,to]=await Promise.all([repo.player(id),repo.player(body.targetId)]);
      const rankTerms=mode==='ranked'?ranking.quote([from.rank,to.rank]):undefined,fee=rankTerms?.fee||repo.FEE;
      if(!available(id)||!available(to.id)||reserved.has(id)||reserved.has(to.id))fail('同學目前無法接受邀請。');
      const pet=from.pets.find(p=>p.petId===body.petId);if(!pet)fail('請選擇自己擁有的出戰寵物。',403);if(!to.pets.length)fail('同學暫時沒有可出戰的寵物。');if(from.balance<fee)fail('你需要 '+fee+' 金幣才能邀請對戰。');
      const inv={id:randomUUID(),mode,rankTerms,rankTier:mode==='ranked'?from.rank.tier:undefined,from:{id:from.id,name:from.name,className:from.className,fighterId:pet.fighterId},to:{id:to.id,name:to.name},petId:pet.petId,stageId:body.stageId,status:'pending',fee,expiresAt:now()+inviteMs};
      invites.set(inv.id,inv);inviteKeys.set(key,inv.id);reserved.set(id,inv.id);reserved.set(to.id,inv.id);lastInvite.set(id,now());noticeInvite(inv);presence();return {invitation:inv};
    });
    handle('duel:reply',async body=>{
      const inv=invites.get(body.inviteId);if(!inv||inv.to.id!==id)fail('找不到給你的邀請。',404);
      if(inv.status==='accepted'){const r=rooms.get(inv.matchId);if(r&&!terminal(r.meta))return {session:info(r,id)};fail('這场對戰已結束。');}
      if(inv.status!=='pending')fail(inv.message||'邀請已失效。');if(inv.expiresAt<=now()){closeInvite(inv,'expired','邀請已逾時，雙方均未扣款。');fail('邀請已逾時。');}
      if(body.accept===false){closeInvite(inv,'declined','同學婉拒了邀請，雙方均未扣款。');return {invitation:inv};}
      if(body.accept!==true||typeof body.petId!=='string')fail('請選擇出戰寵物。',400);
      await accessLocks.assertAllowed(inv.from.id);
      if(process.env.PET_BRAWL_ENABLED==='0')fail('大亂鬥暫時未開放。',403);
      if(!available(inv.from.id)||!available(id))fail('其中一位同學已離線或正在遊戲。');
      inv.status='accepting';let charged=null;
      try{const receiver=await repo.player(id),pet=receiver.pets.find(p=>p.petId===body.petId);if(!pet)fail('請使用自己擁有的出戰寵物。',403);
        const meta={id:randomUUID(),inviteId:inv.id,mode:inv.mode,rankTerms:inv.rankTerms,rankTier:inv.rankTier,version:catalog.VERSION,stageId:inv.stageId,seed:randomBytes(4).readUInt32LE(0),players:[{id:inv.from.id,name:inv.from.name,petId:inv.petId,fighterId:inv.from.fighterId},{id,name:receiver.name,petId:pet.petId,fighterId:pet.fighterId}]};
        charged=await repo.charge(meta,()=>inv.status==='accepting'&&inv.expiresAt>now()&&available(inv.from.id)&&available(id));
        await Promise.all(meta.players.map(p=>accessLocks.assertAllowed(p.id)));
        const r={meta:charged,state:sim.createBattle({mode:'pvp',fighterId:meta.players[0].fighterId,opponentId:meta.players[1].fighterId,stageId:meta.stageId,difficulty:'normal',seed:meta.seed}),phase:'preparing',controllers:[null,null],ready:[false,false],masks:[0,0],pressed:[0,0],seq:[-1,-1],inputAt:[0,0],createdAt:now(),frameSeq:0,events:[],clockAt:now(),accumulator:0};rooms.set(meta.id,r);
        inv.status='accepted';inv.matchId=meta.id;inv.closedAt=now();reserved.delete(inv.from.id);reserved.delete(id);noticeInvite(inv);announceMatch(r);presence();return {session:info(r,id)};
      }catch(e){if(charged)await repo.finalize(charged.id,{status:'cancelled',reason:'preparation_error'},true);inv.status='pending';closeInvite(inv,'failed',e.status?e.message:'未能開場，入場費已退回。');throw e;}
    });
    handle('duel:cancel',body=>{const inv=invites.get(body.inviteId);if(!inv||inv.from.id!==id)fail('找不到你的邀請。',404);if(inv.status==='pending')closeInvite(inv,'cancelled','邀請已取消，雙方均未扣款。');else if(inv.status==='accepting'||inv.status==='accepted')fail('同學已接受，請先完成這場對戰。');return {invitation:inv};});
    const own=matchId=>{const r=rooms.get(matchId),index=r?.meta.players.findIndex(p=>p.id===id)??-1;if(!r||index<0||terminal(r.meta))fail('找不到你的進行中對戰。',404);return {r,index};};
    handle('duel:sync',body=>{const r=rooms.get(body.matchId);if(!r||!r.meta.players.some(p=>p.id===id))fail('找不到你的進行中對戰。',404);return terminal(r.meta)?{result:{match:r.meta,winnerIndex:r.meta.winnerIndex??null,refunded:!!r.meta.refunded}}:{frame:{...frame(r),events:[]}};});
    handle('duel:ready',body=>{const {r,index}=own(body.matchId);if(r.controllers[index]&&r.controllers[index]!==socket.id&&members.has(r.controllers[index]))fail('這個帳戶已在另一個分頁或裝置操作對戰。');if(r.ready[index]&&r.controllers[index]===socket.id)return {session:info(r,id)};r.controllers[index]=socket.id;r.ready[index]=true;r.seq[index]=-1;r.masks[index]=r.pressed[index]=0;r.inputAt[index]=now();
      if(r.ready.every(Boolean)&&r.controllers.every(s=>members.has(s))){r.startAt=now()+countdownMs;r.phase='countdown';r.clockAt=now();r.accumulator=0;r.reconnectUntil=0;}broadcast(r);return {session:info(r,id)};});
    socket.on('duel:input',body=>{try{const {r,index}=own(body?.matchId);if(r.controllers[index]!==socket.id||!['playing','countdown'].includes(r.phase))return;
      if(m.locked)return;
      if(!Number.isSafeInteger(body.seq)||body.seq<=r.seq[index]||!Number.isInteger(body.mask)||body.mask<0||body.mask>1023)return;
      if(now()-m.windowAt>1000){m.windowAt=now();m.inputCount=0;}if(++m.inputCount>120)return;
      if(body.mask!==r.masks[index])r.inputDirty=true;
      r.pressed[index]|=body.mask&~r.masks[index]&actionBits;r.masks[index]=body.mask;r.seq[index]=body.seq;r.inputAt[index]=now();
    }catch{}});
    handle('duel:leave',async body=>{const {r,index}=own(body.matchId);const statuses=await accessLocks.studentStatuses(r.meta.players.map(p=>p.id));const locked=[...statuses.values()].some(s=>s.locked);await finish(r,locked?'pet_app_locked':r.started?'surrender':'preparation_cancelled',locked?null:r.started?1-index:null,locked||!r.started);return {};});
    socket.on('disconnect',()=>{members.delete(socket.id);const inv=invites.get(reserved.get(id));if(inv?.status==='pending'&&!online(id))closeInvite(inv,'cancelled','同學已離線，邀請已取消。雙方均未扣款。');
      for(const r of rooms.values()){const index=r.controllers.indexOf(socket.id);if(index<0||terminal(r.meta))continue;r.controllers[index]=null;r.ready[index]=false;r.masks[index]=r.pressed[index]=0;if(r.started){r.phase='reconnecting';r.reconnectUntil=now()+reconnectMs;}else r.phase='preparing';broadcast(r);}presence();
    });
  });
  let sweeping=false,lastPresence=0;
  const tick=setInterval(()=>{if(!sim)return;const time=now();
    for(const r of rooms.values()){
      if(terminal(r.meta)){if(time-Date.parse(r.meta.finishedAt||r.meta.updatedAt)>300000)rooms.delete(r.meta.id);continue;}
      if(r.finishRetry&&!r.finishing){if(time<(r.retryAt||0))continue;const args=r.finishRetry;r.finishRetry=null;void finish(r,args.reason,args.winnerIndex,args.refund);continue;}
      if(r.finishing)continue;
      if(!r.started&&time-r.createdAt>prepareMs){void finish(r,'preparation_timeout',null,true);continue;}
      if(r.phase==='reconnecting'&&time>=r.reconnectUntil){const connected=r.controllers.map(s=>s&&members.has(s));void finish(r,connected.some(Boolean)?'disconnect':'both_disconnected',connected[0]?0:connected[1]?1:null,!connected.some(Boolean));continue;}
      if(r.phase==='countdown'&&time>=r.startAt&&!r.starting){r.starting=true;void repo.finalize(r.meta.id,{status:'playing'}).then(meta=>{if(terminal(r.meta)||r.finishing)return;r.meta=meta;if(r.phase!=='countdown'||!r.controllers.every(s=>members.has(s)))return;r.started=true;r.phase='playing';r.clockAt=now();r.accumulator=0;broadcast(r);}).catch(()=>{void finish(r,'preparation_error',null,true);}).finally(()=>r.starting=false);}
      if(r.phase!=='playing')continue;
      r.accumulator+=Math.min(250,time-r.clockAt);r.clockAt=time;let frames=0;
      while(r.accumulator>=1000/60&&frames++<15){const masks=r.masks.map((mask,i)=>time-r.inputAt[i]<400?mask|r.pressed[i]:r.pressed[i]);r.pressed=[0,0];sim.stepBattle(r.state,masks[0],masks[1]);r.events.push(...r.state.events);r.accumulator-=1000/60;
        if(['won','lost','draw'].includes(r.state.status)){broadcast(r);void finish(r,'battle_complete',r.state.status==='draw'?null:r.state.status==='won'?0:1);break;}
      }
      // Send the first authoritative step after an input transition immediately.
      // Held movement has a 30 Hz display budget; no extra simulation steps or
      // queued old display frames are introduced by input or congestion.
      if(r.phase==='playing'&&!r.finishing&&frames>0&&(r.inputDirty||time>=(r.broadcastDueAt||0))){
        const urgent=r.inputDirty,due=r.broadcastDueAt;
        r.inputDirty=false;
        broadcast(r,true);
        r.broadcastDueAt=!due||urgent?time+displayPeriod:due+(Math.floor((time-due)/displayPeriod)+1)*displayPeriod;
      }
    }
    if(sweeping)return;sweeping=true;
    for(const inv of invites.values()){if(inv.status==='pending'&&time>=inv.expiresAt)closeInvite(inv,'expired','邀請已逾時，雙方均未扣款。');if(inv.closedAt&&time-inv.closedAt>300000)invites.delete(inv.id);}
    for(const [key,id] of inviteKeys)if(!invites.has(id))inviteKeys.delete(key);for(const [id,at] of lastInvite)if(time-at>300000&&!all(id).length)lastInvite.delete(id);if(time-lastPresence>=1000){lastPresence=time;presence();}sweeping=false;
  },1000/60);tick.unref();
  const close=()=>{lifecycle.abort();clearTimeout(recoveryTimer);clearInterval(tick);clearInterval(accessTimer);clearInterval(rankTimer);accessLocks.events.off('changed',refreshAccess);repo.events.off('accountRemoved',accountRemoved);};io.httpServer?.once('close',close);
  return {startup,ns,rooms,invites,close};
};
