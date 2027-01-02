import { api, ApiError } from './api';
import type { PetAccessStatus } from './access-types';
import type { Locale } from './types';
import { accessLockIcon, escapeAccessHtml as esc, hkTime } from './access-ui';

// This guard owns a separate DOM root so a late game/modal render cannot replace its screen.
export class PetAccessGate {
  private root = document.createElement('section');
  private access?: PetAccessStatus;
  private blocked = true;
  private started = false;
  private starting = false;
  private request?: { controller: AbortController; watching: boolean };
  private accessVersion?: string;
  private accessSockets = new Set<object>();
  private get hasPush() {
    return this.accessSockets.size > 0 && this.verifiedOpen() && !this.failures;
  }
  private revision = 0;
  private timer?: number;
  private abort = new AbortController();
  private signature = '';
  private failures = 0;
  private verifiedUntil = 0;
  private validityTimer?: number;
  private authenticationRequired = false;
  private blockingEventsBound = false;
  private readonly preventGameInput = (event: Event) => {
    if (!this.blocked) return;
    const inside = event.target instanceof Node && this.root.contains(event.target);
    if (event.type === 'keydown' || event.type === 'keyup' || !inside) event.stopImmediatePropagation();
    if (!inside) event.preventDefault();
    if (event instanceof KeyboardEvent && event.key === 'Tab') {
      const nodes = [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
      if (!nodes.length) return;
      const index = nodes.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey ? index <= 0 : index === nodes.length - 1 || index < 0) {
        event.preventDefault(); nodes[event.shiftKey ? nodes.length - 1 : 0].focus();
      }
    }
  };
  private syncBlockingListeners(blocked: boolean) {
    if (this.blockingEventsBound === blocked) return;
    this.blockingEventsBound = blocked;
    const types = ['keydown', 'keyup', 'pointerdown', 'pointerup', 'pointermove', 'click', 'touchstart', 'touchmove'];
    if (blocked) types.forEach(type => window.addEventListener(type, this.preventGameInput, { capture: true, passive: false }));
    else types.forEach(type => window.removeEventListener(type, this.preventGameInput, { capture: true }));
  }
  constructor(private app: HTMLElement, private locale: Locale, private startApp: () => Promise<void>, private setLocked: (locked: boolean) => void) {
    this.root.className = 'pet-access-overlay'; this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true'); this.root.setAttribute('aria-labelledby', 'petAccessTitle');
    document.body.append(this.root);
    this.setBlocked(true);
    this.setLocked(true);
    const signal = this.abort.signal;
    // A live game socket already receives teacher lock events. Keep periodic
    // HTTP verification and resume watching immediately if the last socket drops.
    window.addEventListener('pet:access-socket', event => {
      const { socket, connected } = (event as CustomEvent).detail;
      if (connected) this.accessSockets.add(socket);
      else if (this.accessSockets.delete(socket) && !this.accessSockets.size) void this.check();
    }, { signal });
    window.addEventListener('pet:access', event => {
      const access=(event as CustomEvent<PetAccessStatus>).detail;
      if(!this.validStatus(access))return;
      this.revision++;
      if(this.authenticationRequired&&!access.locked){void this.check();return;}
      void this.apply(access);
    }, { signal });
    window.addEventListener('online', () => void this.check(), { signal });
    window.addEventListener('pageshow', () => void this.check(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { clearTimeout(this.timer); this.cancelRequest(); }
      else { if(!this.started||!this.verifiedOpen())this.setBlocked(true); void this.check(); }
    }, { signal });
    this.root.addEventListener('click', event => { if ((event.target as HTMLElement).closest('[data-access-check]')) void this.check(); }, { signal });
    window.addEventListener('pagehide', event => { if (!event.persisted) this.dispose(); }, { signal });
    this.render('checking');
  }
  private t(zh: string, en: string) { return this.locale === 'zh-HK' ? zh : en; }
  async init() { await this.check(); }
  private setBlocked(blocked: boolean) {
    const changed = this.blocked !== blocked;
    this.blocked = blocked; this.app.inert = blocked;
    this.syncBlockingListeners(blocked);
    const notifications = document.querySelector<HTMLElement>('#pvp-notifications');
    if (notifications) notifications.inert = blocked;
    document.body.classList.toggle('pet-access-blocked', blocked);
    this.root.hidden = !blocked;
    if (changed) this.setLocked(blocked);
  }
  private render(kind: 'checking' | 'locked' | 'error', error?: string) {
    const signature = JSON.stringify({ kind, access: kind === 'locked' ? this.access && { className: this.access.className, note: this.access.note, endsAt: this.access.endsAt } : null, error });
    if (signature === this.signature) return;
    this.signature = signature;
    const title = kind === 'locked' ? this.t('樂園休息中', 'Paradise is taking a break') : kind === 'error' ? this.t('暫未能確認樂園狀態', 'Checking paradise access') : this.t('正在確認樂園開放時間…', 'Checking paradise hours…');
    const description = kind === 'locked' ? this.access?.note || this.t('老師已暫時鎖定寵物樂園。請先專心上課，開放後再回來找夥伴吧。', 'Your teacher has temporarily locked Pet Paradise. Focus on your lesson and come back when it reopens.') : kind === 'error' ? error || this.t('連線未完成，請稍後再試。', 'Could not confirm access. Please retry.') : this.t('請稍候，正在準備你的樂園。', 'Please wait while we prepare your paradise.');
    this.root.innerHTML = `<div class="pet-access-lock-card"><div class="pet-access-lock-art">${accessLockIcon}<i>✦</i><i>✧</i></div><p class="eyebrow">PET PARADISE</p><h1 id="petAccessTitle">${esc(title)}</h1><p class="pet-access-lock-note">${esc(description)}</p>${kind === 'locked' ? `<div class="pet-access-lock-time"><b>${esc(this.access?.className || this.t('你的班級', 'Your class'))}</b><span>${this.access?.endsAt ? this.t(`預計 ${hkTime(this.access.endsAt, this.locale)} 自動開放`, `Automatically reopens ${hkTime(this.access.endsAt, this.locale)}`) : this.t('等待老師解鎖', 'Waiting for your teacher to unlock')}</span><small>${this.t('時間以香港時間為準 · 開放後本頁會自動更新', 'Hong Kong time · This page updates automatically')}</small></div>` : ''}<div class="pet-access-lock-actions"><a class="primary" href="/">${this.t('返回學習平台', 'Back to learning')}</a><button type="button" class="secondary" data-access-check>${this.t('檢查開放狀態', 'Check access')}</button></div><p class="pet-access-lock-status" role="status" aria-live="polite"></p></div>`;
    this.root.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }
  private validStatus(access: PetAccessStatus) {
    return access&&typeof access.locked==='boolean'&&Number.isFinite(access.serverNow);
  }
  private verifiedOpen() {
    return !this.authenticationRequired&&this.access?.locked===false&&performance.now()<this.verifiedUntil;
  }
  private remember(access: PetAccessStatus, checkedAt: number) {
    this.access=access;this.failures=0;
    clearTimeout(this.validityTimer);
    if(access.locked){this.verifiedUntil=0;return;}
    // Brief transport failures do not revoke a confirmed permission. Bound it
    // independently of retries, and never carry it past a known lock boundary.
    const boundary=access.nextChangeAt?Date.parse(access.nextChangeAt)-access.serverNow:Infinity;
    this.verifiedUntil=checkedAt+Math.max(0,Math.min(30000,Number.isFinite(boundary)?boundary:Infinity));
    this.validityTimer=window.setTimeout(()=>{
      if(this.abort.signal.aborted||this.access?.locked||this.authenticationRequired)return;
      this.setBlocked(true);this.render('checking');void this.check(false);
    },Math.max(0,this.verifiedUntil-performance.now()));
  }
  private async apply(access: PetAccessStatus, checkedAt=performance.now()) {
    if (this.abort.signal.aborted) return;
    this.remember(access,checkedAt);
    if (access.locked) { this.setBlocked(true); this.render('locked'); return; }
    if(!this.verifiedOpen()){this.setBlocked(true);this.render('checking');return;}
    if (!this.started) {
      if (this.starting) return;
      this.starting = true; this.setBlocked(true); this.render('checking');
      try {
        await this.startApp(); this.started = true;
        if (this.access?.locked) { this.setBlocked(true); this.render('locked'); }
        else if(this.verifiedOpen())this.setBlocked(false);
        else {this.setBlocked(true);this.render('checking');}
      } catch (error) {
        // A bootstrap rejected mid-start publishes the authoritative lock through api.ts.
        if (this.access?.locked) this.render('locked'); else this.render('error', (error as Error).message);
      } finally { this.starting = false; }
    } else this.setBlocked(false);
  }
  private cancelRequest() {
    const request = this.request;
    this.request = undefined;
    request?.controller.abort();
  }
  private async check(immediate = true) {
    if (this.abort.signal.aborted || document.hidden) return;
    if (this.request) {
      if (!immediate || !this.request.watching) return;
      this.cancelRequest();
    }
    clearTimeout(this.timer);
    const version = !this.hasPush && !immediate && !this.failures ? this.accessVersion : undefined;
    const request = { controller: new AbortController(), watching: Boolean(version) };
    this.request = request;
    const deadline = window.setTimeout(() => request.controller.abort(new DOMException('Request timed out', 'TimeoutError')), version ? 15000 : 5000);
    const revision = this.revision,checkedAt=performance.now();
    try {
      const { access, accessVersion, watchedMs } = await api.petAccess(request.controller.signal, version);
      if(revision!==this.revision||this.request!==request||this.abort.signal.aborted)return;
      if(!this.validStatus(access))throw new Error('Invalid access status');
      this.accessVersion = accessVersion;
      this.authenticationRequired=false;
      const waited = typeof watchedMs === 'number' && Number.isFinite(watchedMs) ? Math.max(0, watchedMs) : 0;
      await this.apply(access, Math.min(performance.now(), checkedAt + waited));
      const status = this.root.querySelector('.pet-access-lock-status');
      if (status) status.textContent = access.locked ? this.t('已檢查：仍在鎖定中。', 'Checked: still locked.') : '';
    } catch (error) {
      // A late HTTP failure must not replace a newer socket/API decision.
      if(revision!==this.revision||this.request!==request||this.abort.signal.aborted)return;
      this.failures++;
      if(error instanceof ApiError&&[401,403].includes(error.status)){
        this.authenticationRequired=true;this.verifiedUntil=0;clearTimeout(this.validityTimer);
        this.setBlocked(true);this.render('error',this.t('登入已到期，請返回學習平台重新登入。','Your sign-in has expired. Return to learning and sign in again.'));
      } else if (this.access?.locked) {
        const status = this.root.querySelector('.pet-access-lock-status');
        if (status) status.textContent = this.t('正在重新連線，請稍候。', 'Reconnecting. Please wait.');
      } else if(!this.started||!this.verifiedOpen()){this.setBlocked(true);this.render('error');}
    } finally {
      clearTimeout(deadline);
      if (this.request === request) {
        this.request = undefined;
        const delay = this.hasPush ? 12000 : this.accessVersion && !this.failures ? 250 : Math.min(30000, 2000 * 2 ** Math.min(this.failures, 4));
        if (!this.abort.signal.aborted && !document.hidden) {
          this.timer = window.setTimeout(() => void this.check(false), delay + Math.random() * 500);
        }
      }
    }
  }
  private dispose() { this.syncBlockingListeners(false); this.abort.abort(); this.cancelRequest(); clearTimeout(this.timer); clearTimeout(this.validityTimer); }
}
