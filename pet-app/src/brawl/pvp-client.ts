import { trackAccessSocket } from '../access-socket';
import './pvp.css';
import { decodeDuelFrame } from '../../lib/brawl/duel-frame-wire.mjs';
import type {BattleState} from '../../lib/brawl/simulation.mjs';
import type {Identity} from '../types';
import type {RankProfile,RankResult,RankedTerms} from './ranking-types';
import {rankBadge,rankTermsText} from './rank-display';
import {inApp, pupils} from './app';
interface Socket {connected:boolean;connect():void;on(event:string,fn:(payload?:any)=>void):void;emit(event:string,payload:any,ack?:(result:any)=>void):void;timeout(ms:number):{emit(event:string,payload:any,ack:(error:Error|null,result:any)=>void):void};disconnect():void}
export interface OnlinePeer {rankTerms?:RankedTerms;id:string;name:string;className:string;available:boolean;hasFighter:boolean;rank:RankProfile}
export interface DuelInvitation {rankTerms?:RankedTerms;id:string;mode?:'friendly'|'ranked';rankTier?:number;from:{id:string;name:string;className:string;fighterId:string};to:{id:string;name:string};petId:string;stageId:string;status:string;fee:number;expiresAt:number;message?:string;matchId?:string}
export interface DuelMatch {rankTerms?:RankedTerms;id:string;mode?:'friendly'|'ranked';rankTier?:number;rankResults?:RankResult[];players:{id:string;name:string;petId:string;fighterId:string}[];stageId:string;fee:number;status:string;version:string;reason?:string;winnerIndex?:number|null;refunded?:boolean}
export interface DuelSession {match:DuelMatch;playerIndex:number;phase:string;startAt:number;state:BattleState}
export interface DuelFrame {matchId:string;frameSeq:number;phase:string;startAt:number;reconnectUntil:number;state:BattleState;events:any[]}
const esc=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
let clientScript:Promise<void>|undefined;
function loadClient(){return clientScript??=new Promise<void>((resolve,reject)=>{if((window as any).io){resolve();return;}const script=document.createElement('script');script.src='/socket.io/socket.io.js';script.async=true;script.dataset.buiOptional='';script.onload=()=>resolve();script.onerror=()=>{clientScript=undefined;script.remove();reject(new Error('未能連接同學對戰。'));};document.head.append(script);});}
const startupRetryDelays = [750, 1500, 3000, 5000];
export class PvPClient extends EventTarget {
  private accessLocked=false;
  setAccessLocked(locked:boolean){this.accessLocked=locked;this.input(0,true);this.notifications.inert=locked;this.notifications.hidden=locked;if(!locked&&!this.connected)void this.start();void this.ping().catch(()=>{});}
  peers:OnlinePeer[]=[];invitation?:DuelInvitation;session?:DuelSession;connected=false;
  self?:{balance:number;pets:{petId:string;fighterId:string}[];rank:RankProfile};
  stalled=false;
  private lastFrameAt=0;private frameWatchdog?:number;private syncing=false;
  private socket?:Socket;private starting=false;private completed=new Set<string>();private busy=false;private active=!document.hidden;private closed=false;private abort=new AbortController();private notifications:HTMLElement;private heartbeat?:number;private invitationClock?:number;private lastMask=0;private lastSent=0;private sequence=0;private lastFrame=-1;private accepting=false;private selectedPet='';private lastNotice='';private needsResume=false;
  private connectionEpoch = 0;
  private presenceRequested = 0;
  private presenceApplied = 0;
  private pageCached = false;
  private invitationRevision = 0;
  private startupAttempts = 0;
  private startupRetry?: number;
  constructor(private identity:Identity){super();this.notifications=document.createElement('div');this.notifications.id='pvp-notifications';this.notifications.className='pvp-notifications';document.body.append(this.notifications);const signal=this.abort.signal;
    document.addEventListener('visibilitychange', () => this.setActive(!this.pageCached && !document.hidden), { signal });
    window.addEventListener('blur', () => this.input(0, true), { signal });
    window.addEventListener('pagehide', event => {
      if (event.persisted) {
        this.pageCached = true;
        this.setActive(false);
      } else this.destroy();
    }, { signal });
    window.addEventListener('pageshow', event => {
      if (event.persisted) {
        this.pageCached = false;
        this.setActive(!document.hidden);
      }
    }, { signal });
    this.notifications.addEventListener('change',event=>{const e=event.target as HTMLSelectElement;if(e.matches('[data-duel-pet]'))this.selectedPet=e.value;},{signal});
    this.notifications.addEventListener('click',event=>{const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-duel-action]');if(!button)return;void this.notificationAction(button.dataset.duelAction!).catch(e=>this.notify(e.message));},{signal});
  }
  t(zh:string,en:string){return this.identity.language==='en-US'?pupils(en):zh;}
  private needsSocket() {
    const liveMatch = this.session && !['finished', 'cancelled'].includes(this.session.phase);
    const invitationInProgress = this.invitation && ['pending', 'accepting'].includes(this.invitation.status);
    return this.active || liveMatch || invitationInProgress || this.accepting || this.expectedMatchId();
  }

  private expectedMatchId() {
    const matchId = this.invitation?.status === 'accepted' ? this.invitation.matchId : undefined;
    return matchId && !this.completed.has(matchId) && this.session?.match.id !== matchId ? matchId : undefined;
  }

  private suspendIdleSocket() {
    if (this.needsSocket()) return;
    this.clearStartupRetry();
    this.startupAttempts = 0;
    this.socket?.disconnect();
  }

  private setActive(active: boolean) {
    if (this.active === active || this.closed) return;
    this.active = active;
    if (!active) {
      this.input(0, true);
      this.suspendIdleSocket();
    }
    if (this.socket?.connected) {
      this.reportVisibility();
      void this.ping().catch(() => {});
    } else if (active) {
      void this.start();
    }
  }

  private reportVisibility() {
    this.socket?.emit('transport:visibility', this.active ? 'visible' : 'hidden');
  }

  private clearStartupRetry() {
    clearTimeout(this.startupRetry);
    this.startupRetry = undefined;
  }

  private queueStartupRetry() {
    const delay = startupRetryDelays[this.startupAttempts];
    if (this.closed || !this.needsSocket() || this.startupRetry !== undefined || delay === undefined) return;
    ++this.startupAttempts;
    const epoch = this.connectionEpoch;
    this.startupRetry = window.setTimeout(() => {
      this.startupRetry = undefined;
      if (epoch === this.connectionEpoch) void this.start();
    }, delay + Math.random() * 250);
  }

  private startSocketTimers() {
    this.stopSocketTimers();
    this.frameWatchdog = window.setInterval(() => {
      if (!this.active || this.session?.phase !== 'playing' || performance.now() - this.lastFrameAt <= 1000) return;
      if (!this.stalled) { this.stalled = true; this.change(); }
      void this.syncFrames();
    }, 250);
    this.heartbeat = window.setInterval(() => void this.ping().catch(() => {}), 10000);
    this.invitationClock = window.setInterval(() => {
      if (!this.active || this.invitation?.status !== 'pending') return;
      const timer = this.notifications.querySelector('[data-duel-countdown]');
      if (timer) timer.textContent = String(Math.max(0, Math.ceil((this.invitation.expiresAt - Date.now()) / 1000)));
    }, 1000);
  }

  private stopSocketTimers() {
    clearInterval(this.frameWatchdog);
    clearInterval(this.heartbeat);
    clearInterval(this.invitationClock);
  }

  async start() {
    if (this.closed || this.starting || !this.needsSocket()) return;
    if (this.socket) {
      this.socket.connect();
      return;
    }
    this.starting = true;
    try {
      await loadClient();
      if (this.closed || !this.needsSocket()) return;
      const socket: Socket = (window as any).io('/pet-brawl', {
        forceNew: true, autoConnect: false, withCredentials: true,
        auth: { duelFrameVersion: 1 },
        // Socket.IO cannot switch transports when WebSocket opens without an Engine.IO handshake.
        transports: ['polling', 'websocket'], tryAllTransports: true, timeout: 6000,
      });
      this.socket = socket;
      trackAccessSocket(socket, this.abort.signal);
      socket.on('connect', () => {
        ++this.connectionEpoch;
        this.clearStartupRetry();
        this.startupAttempts = 0;
        this.connected = true;
        this.stalled = false;
        this.lastFrameAt = performance.now();
        this.sequence = 0;
        this.lastMask = 0;
        this.lastFrame = -1;
        this.needsResume = true;
        if (!this.needsSocket()) {
          this.suspendIdleSocket();
          return;
        }
        this.startSocketTimers();
        this.reportVisibility();
        // The namespace handshake has already read the latest player profile.
        const epoch = this.connectionEpoch;
        void this.ping().catch(error => {
          if (this.active && this.connectionEpoch === epoch) this.notify(error.message);
        });
        this.change();
      });
      socket.on('disconnect', () => {
        ++this.connectionEpoch;
        this.connected = false;
        this.stopSocketTimers();
        this.change();
      });
      socket.on('connect_error', error => {
        if (error?.data?.access) window.dispatchEvent(new CustomEvent('pet:access', { detail: error.data.access }));
        if (error?.data?.code === 'DUEL_TEMPORARILY_UNAVAILABLE') this.queueStartupRetry();
        else this.clearStartupRetry();
        this.connected = false;
        this.change();
      });
      socket.on('pet:access', access => window.dispatchEvent(new CustomEvent('pet:access', { detail: access })));
      socket.on('duel:peers', data => { this.peers = data.peers; this.change(); });
      socket.on('duel:invitation', invitation => this.receiveInvitation(invitation));
      socket.on('duel:match', session => this.receiveMatch(session));
      socket.on('duel:frame', frame => this.receiveFrame(frame));
      socket.on('duel:frame:v1', frame => this.receiveFrame(decodeDuelFrame<DuelFrame>(frame)));
      socket.on('duel:result', result => this.receiveResult(result));
      socket.on('duel:ranking-changed', () => {
        void this.ping(true).then(() => this.dispatchEvent(new Event('wallet'))).catch(() => {});
      });
      socket.connect();
    } catch {
      this.connected = false;
      this.change();
    } finally {
      this.starting = false;
    }
  }

  private get matchStorageKey() { return 'pet-live-duel:' + this.identity.id; }

  private savedMatchId() {
    try { return sessionStorage.getItem(this.matchStorageKey); }
    catch { return null; }
  }

  private saveMatchId(id?: string) {
    try {
      if (id) sessionStorage.setItem(this.matchStorageKey, id);
      else sessionStorage.removeItem(this.matchStorageKey);
    } catch { /* The namespace identifies a live match by the signed-in player. */ }
  }
  private change(){this.dispatchEvent(new Event('change'));}
  private request<T=any>(event:string,payload:any,timeoutMs=12000):Promise<T>{return new Promise((resolve,reject)=>{if(!this.socket?.connected){reject(new Error(this.t('連線中，請稍後再試。','Connecting. Please try again shortly.')));return;}this.socket.timeout(timeoutMs).emit(event,payload,(error,data)=>{if(error||!data){reject(new Error(this.t('回覆較慢，請稍後重試。','The reply is taking longer. Please retry.')));return;}if(data.success===false){if(data.access)window.dispatchEvent(new CustomEvent('pet:access',{detail:data.access}));reject(new Error(data.message));}else resolve(data);});});}
  private receiveFrame(frame:DuelFrame,sync=false){if(!this.session||frame.matchId!==this.session.match.id||frame.frameSeq<this.lastFrame||frame.frameSeq===this.lastFrame&&!sync||frame.state.tick<this.session.state.tick)return;this.lastFrame=frame.frameSeq;this.lastFrameAt=performance.now();const changed=this.stalled;this.stalled=false;this.session.phase=frame.phase;this.session.startAt=frame.startAt;this.session.state=frame.state;this.dispatchEvent(new CustomEvent<DuelFrame>('frame',{detail:frame}));if(changed)this.change();}
  private async syncFrames() {
    if (this.syncing || this.closed || !this.session) return;
    this.syncing = true;
    const id = this.session.match.id;
    const epoch = this.connectionEpoch;
    try {
      const data = await this.request('duel:sync', { matchId: id }, 4000);
      if (this.session?.match.id !== id || this.closed || epoch !== this.connectionEpoch) return;
      if (data.result) this.receiveResult(data.result);
      else if (data.frame) this.receiveFrame(data.frame, true);
    } catch {
      if (!this.closed && this.active && this.socket?.connected && epoch === this.connectionEpoch) {
        this.socket.disconnect();
        this.socket.connect();
      }
    } finally {
      this.syncing = false;
    }
  }

  async ping(refresh = false) {
    if (!this.socket?.connected || this.closed) return;
    const activeMatch = this.session && !['finished', 'cancelled'].includes(this.session.phase) ? this.session.match.id : null;
    const epoch = this.connectionEpoch;
    const request = ++this.presenceRequested;
    const invitationRevision = this.invitationRevision;
    const data = await this.request('duel:presence', {
      active: this.active && !this.accessLocked,
      busy: this.busy,
      refresh,
      matchId: activeMatch || this.expectedMatchId() || this.savedMatchId(),
    });
    if (this.closed || epoch !== this.connectionEpoch || request < this.presenceApplied) return;
    this.presenceApplied = request;
    this.peers = data.peers;
    const walletChanged = this.self && JSON.stringify(this.self) !== JSON.stringify(data.self);
    this.self = data.self;
    if (this.invitationRevision === invitationRevision) {
      if (data.invitation) {
        if (walletChanged) this.notifications.querySelector('.pvp-invite-card')?.remove();
        this.receiveInvitation(data.invitation);
      } else if (this.invitation?.status === 'pending' || (this.expectedMatchId() && !data.session && !data.result)) {
        ++this.invitationRevision;
        this.invitation = undefined;
        this.notifications.querySelector('.pvp-invite-card')?.remove();
      }
    }
    if (data.session) this.receiveMatch(data.session);
    if (data.result) this.receiveResult(data.result);
    this.change();
    this.suspendIdleSocket();
  }
  setBusy(busy:boolean){if(this.busy===busy)return;this.busy=busy;void this.ping().catch(()=>{});}
  async reserveLocal(){if(this.session&&!['finished','cancelled'].includes(this.session.phase))throw new Error(this.t('請先完成同學對戰。','Finish your live duel first.'));if(this.invitation?.status==='pending'){if(this.invitation.from.id===this.identity.id)await this.cancel();else await this.reply(false);}this.setBusy(true);await this.ping();}
  async invite(targetId:string,petId:string,stageId:string,key:string,mode:'friendly'|'ranked'='friendly'){const response=await this.request('duel:invite',{targetId,petId,stageId,key,mode});this.receiveInvitation(response.invitation);return response.invitation as DuelInvitation;}
  async cancel(){if(this.invitation)await this.request('duel:cancel',{inviteId:this.invitation.id});}
  async reply(accept:boolean,petId?:string){if(!this.invitation)return;const response=await this.request('duel:reply',{inviteId:this.invitation.id,accept,petId});if(response.invitation)this.receiveInvitation(response.invitation);if(response.session)this.receiveMatch(response.session);}
  private receiveInvitation(inv:DuelInvitation){++this.invitationRevision;this.invitation=inv;this.change();if(inv.status==='pending'){this.renderInvitation();return;}this.notifications.querySelector('.pvp-invite-card')?.remove();if(inv.status!=='accepted'&&inv.status!=='accepting'){this.notify(inv.message||this.t('邀請已結束，雙方均未扣款。','Invitation closed. Neither student was charged.'));this.suspendIdleSocket();}}
  private receiveMatch(session:DuelSession){if(this.completed.has(session.match.id))return;const old=this.session?.match.id;if(old===session.match.id&&!this.needsResume){this.session!.match=session.match;return;}this.session=session;this.lastFrameAt=performance.now();this.stalled=false;this.saveMatchId(session.match.id);if(old!==session.match.id){this.lastFrame=-1;this.sequence=0;this.lastMask=0;}this.notifications.querySelector('.pvp-invite-card')?.remove();if(old!==session.match.id||this.needsResume){this.needsResume=false;this.dispatchEvent(new CustomEvent<DuelSession>('match',{detail:session}));}this.change();}
  private receiveResult(result:any){if(this.completed.has(result.match.id))return;this.completed.add(result.match.id);if(this.completed.size>64)this.completed.delete(this.completed.values().next().value!);this.saveMatchId();if(this.session&&result.match.id===this.session.match.id){this.session.match=result.match;this.session.phase=result.match.status;}else if(result.refunded)this.notify(this.t(`上次對戰已中斷，${result.match.fee} 金幣入場費已退回。`,`Your interrupted duel entry fee of ${result.match.fee} coins was refunded.`));const rank=result.match.rankResults?.find((r:RankResult)=>r.studentId===this.identity.id);if(rank&&this.self)this.self.rank=rank;this.dispatchEvent(new CustomEvent('result',{detail:result}));this.change();this.suspendIdleSocket();void this.ping(true).catch(()=>{});}
  async ready(){if(!this.session)return;const response=await this.request('duel:ready',{matchId:this.session.match.id});this.session=response.session;this.change();}
  input(mask:number,force=false){if(this.accessLocked)mask=0;if(!this.socket?.connected||!this.session||!['playing','countdown'].includes(this.session.phase))return;const time=performance.now();if(!force&&mask===this.lastMask&&time-this.lastSent<100)return;this.lastMask=mask;this.lastSent=time;this.socket.emit('duel:input',{matchId:this.session.match.id,seq:++this.sequence,mask:mask&1023});}
  async leave(){if(this.session)await this.request('duel:leave',{matchId:this.session.match.id});}
  clearResult(){this.saveMatchId();this.session=undefined;++this.invitationRevision;this.invitation=undefined;this.lastFrame=-1;this.suspendIdleSocket();this.setBusy(false);void this.ping(true).catch(()=>{});}
  private async renderInvitation(){const inv=this.invitation!;if(inv.status!=='pending')return;
    const labels=await import('../../lib/brawl/catalog.mjs').catch(()=>null);
    if(!labels||this.closed||this.invitation!==inv||inv.status!=='pending')return;
    const {FIGHTERS,STAGES}=labels;
    const incoming=inv.to.id===this.identity.id,pets=this.self?.pets||[],locale=this.identity.language||'zh-HK';if(!pets.some(p=>p.petId===this.selectedPet))this.selectedPet=pets[0]?.petId||'';
    const current=this.notifications.querySelector('.pvp-invite-card');if(current?.getAttribute('data-invite-id')===inv.id)return;current?.remove();
    const card=document.createElement('section');card.className='pvp-invite-card';card.setAttribute('data-invite-id',inv.id);card.setAttribute('role',incoming?'alertdialog':'status');card.setAttribute('aria-labelledby','duelInviteTitle');
    card.innerHTML=`<p class="pvp-eyebrow">PET BRAWL · ${inv.mode==='ranked'?this.t('排名對戰','RANKED DUEL'):this.t('自由對戰','FREE DUEL')}</p><h2 id="duelInviteTitle">${incoming?(inv.mode==='ranked'?this.t('收到排名對戰邀請','Ranked duel invitation'):this.t('收到對戰邀請','Duel invitation')):this.t('等待同學回覆','Waiting for a reply')}</h2>${inv.mode==='ranked'?`<p>${inv.rankTerms?`${rankBadge(inv.rankTerms.tiers[0],locale)} vs ${rankBadge(inv.rankTerms.tiers[1],locale)}<br>${rankTermsText(inv.rankTerms,incoming?1:0,locale)}`:rankBadge(inv.rankTier??0,locale)} · ${this.t('正式計入排名；開場後投降會判負。','Counts toward rankings; surrender after starting is a loss.')}</p>`:''}<p><b>${esc(incoming?inv.from.name:inv.to.name)}</b> · ${esc(STAGES.find(s=>s.id===inv.stageId)?.name[locale])}</p><p>${this.t('接受邀請後，雙方各支付','Once accepted, each student pays')} <strong>${inv.fee} ${this.t('金幣','coins')}</strong>。${this.t('拒絕或逾時不扣款。','Declining or expiry costs nothing.')}</p><small>${this.t('剩餘','Remaining')} <span data-duel-countdown>${Math.max(0,Math.ceil((inv.expiresAt-Date.now())/1000))}</span>s</small>
      ${incoming?`<label>${this.t('你的出戰寵物','Your fighter')}<select data-duel-pet>${pets.map(p=>`<option value="${esc(p.petId)}" ${p.petId===this.selectedPet?'selected':''}>${esc(FIGHTERS.find(f=>f.id===p.fighterId)?.name[locale])}</option>`).join('')}</select></label><div class="pvp-invite-actions"><button data-duel-action="reject" class="secondary">${this.t('拒絕','Decline')}</button><button data-duel-action="accept" class="primary" ${!pets.length||(this.self?.balance||0)<inv.fee?'disabled':''}>${this.t(`接受 · 支付 ${inv.fee}`,`Accept · pay ${inv.fee}`)}</button></div>${(this.self?.balance||0)<inv.fee?`<p class="pvp-small">${this.t(`你的餘額不足 ${inv.fee} 金幣。`,`You need at least ${inv.fee} coins.`)}</p>`:''}`:`<button data-duel-action="cancel" class="secondary">${this.t('取消邀請','Cancel invitation')}</button>`}`;
    this.notifications.append(card);if(incoming)card.querySelector<HTMLButtonElement>('[data-duel-action="reject"]')?.focus({preventScroll:true});
  }
  private async notificationAction(action:string){if(this.accepting)return;if(action==='accept'&&innerHeight>innerWidth&&!inApp())throw new Error(this.t('請先將裝置轉為橫向，再接受對戰。','Rotate to landscape before accepting.'));this.accepting=true;this.notifications.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.disabled=true);try{if(action==='accept')await this.reply(true,this.selectedPet);else if(action==='reject')await this.reply(false);else if(action==='cancel')await this.cancel();}finally{this.accepting=false;this.suspendIdleSocket();if(this.invitation?.status==='pending'){this.notifications.querySelector('.pvp-invite-card')?.remove();this.renderInvitation();}}}
  notify(message:string){if(message===this.lastNotice)return;this.lastNotice=message;if(inApp())this.notifications.querySelectorAll('.pvp-notice').forEach(old=>old.remove());const notice=document.createElement('div');notice.className='pvp-notice';notice.setAttribute('role','status');notice.textContent=message;this.notifications.append(notice);window.setTimeout(()=>{notice.remove();if(this.lastNotice===message)this.lastNotice='';},6000);}
  destroy(){if(this.closed)return;this.closed=true;this.clearStartupRetry();this.socket?.disconnect();this.stopSocketTimers();this.abort.abort();this.notifications.remove();}
}
